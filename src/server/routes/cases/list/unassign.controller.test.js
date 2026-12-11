import * as cheerio from 'cheerio'
import { http, HttpResponse } from 'msw'

import { config } from '#config/config.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { getMockServer } from '#mocks/server.js'
import {
  applyScenario,
  mockScenario,
  resetScenario
} from '#test-helpers/msw/scenario.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import {
  followRedirect,
  givenCases,
  makeCaseRecord
} from '#test-helpers/cases-list.js'

function makeAssignedToMeRecord(index, overrides = {}) {
  return makeCaseRecord(index, {
    assignedToId: MOCK_AUTH_USER_OIDS.en,
    assignedToName: 'James Walker',
    ...overrides
  })
}

describe('POST /cases/unassign', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
  })

  afterEach(() => {
    resetScenario()
    config.set('caseManagement.enabled', false)
  })

  it.each([
    ['direct-producers', 'DIRECT_PRODUCER'],
    ['compliance-schemes', 'COMPLIANCE_SCHEME']
  ])(
    'unassigns one %s case and stays on Assigned to me',
    async (type, producerType) => {
      const target = makeAssignedToMeRecord(1, { producerType })
      const remaining = makeAssignedToMeRecord(2, { producerType })
      givenCases([target, remaining])
      const cookie = await app.signIn()

      const postRes = await app.post(
        '/cases/unassign',
        `type=${type}&page=1&caseIds=${target.id}`,
        cookie
      )
      givenCases([
        {
          ...target,
          assignedToId: null,
          assignedToName: null
        },
        remaining
      ])
      const { response: listRes, cookie: listCookie } = await followRedirect(
        app,
        postRes,
        cookie
      )
      const reloadRes = await app.get(postRes.headers.location, listCookie)
      const unassignedTabRes = await app.get(
        `/cases?type=${type}&tab=unassigned`,
        app.nextCookie(reloadRes, listCookie)
      )

      expect(postRes.statusCode).toBe(302)
      expect(postRes.headers.location).toBe(
        `/cases?type=${type}&tab=assigned-to-me`
      )
      expect(listRes.payload).toContain('1 submission unassigned')
      expect(listRes.payload).toContain('Unassigned (1)')
      expect(listRes.payload).toContain('Assigned to me (1)')
      expect(listRes.payload).not.toContain(
        target.displayData.organisationName.value
      )
      expect(listRes.payload).toContain(
        remaining.displayData.organisationName.value
      )
      expect(reloadRes.payload).not.toContain('1 submission unassigned')
      expect(unassignedTabRes.payload).toContain(
        target.displayData.organisationName.value
      )
    }
  )

  it.each([
    ['direct-producers', 'DIRECT_PRODUCER'],
    ['compliance-schemes', 'COMPLIANCE_SCHEME']
  ])(
    'unassigns multiple %s cases and shows plural success banner',
    async (type, producerType) => {
      const cases = [1, 2, 3, 4].map((index) =>
        makeAssignedToMeRecord(index, { producerType })
      )
      givenCases(cases)
      const cookie = await app.signIn()
      const selected = cases
        .slice(0, 3)
        .map((c) => `caseIds=${c.id}`)
        .join('&')

      const postRes = await app.post(
        '/cases/unassign',
        `type=${type}&page=1&${selected}`,
        cookie
      )
      givenCases([
        ...cases.slice(0, 3).map((c) => ({
          ...c,
          assignedToId: null,
          assignedToName: null
        })),
        cases[3]
      ])
      const { response: listRes } = await followRedirect(app, postRes, cookie)

      expect(listRes.payload).toContain('3 submissions unassigned')
      expect(listRes.payload).toContain('Unassigned (3)')
      expect(listRes.payload).toContain('Assigned to me (1)')
      for (const unassigned of cases.slice(0, 3)) {
        expect(listRes.payload).not.toContain(
          unassigned.displayData.organisationName.value
        )
      }
      expect(listRes.payload).toContain(
        cases[3].displayData.organisationName.value
      )
    }
  )

  it('unassigns only page 1 cases and leaves page 2 cases assigned', async () => {
    const cases = Array.from({ length: 25 }, (_, index) =>
      makeAssignedToMeRecord(index + 1)
    )
    givenCases(cases)
    const cookie = await app.signIn()
    const page1Ids = cases
      .slice(0, 20)
      .map((c) => `caseIds=${c.id}`)
      .join('&')

    const postRes = await app.post(
      '/cases/unassign',
      `type=direct-producers&page=1&${page1Ids}`,
      cookie
    )
    givenCases(
      cases.map((c, index) =>
        index < 20
          ? {
              ...c,
              assignedToId: null,
              assignedToName: null
            }
          : c
      )
    )
    const { response: listRes } = await followRedirect(app, postRes, cookie)

    expect(listRes.payload).toContain('20 submissions unassigned')
    expect(listRes.payload).toContain('Unassigned (20)')
    expect(listRes.payload).toContain('Assigned to me (5)')
    expect(listRes.payload).toContain('Producer 021 Ltd')
    expect(listRes.payload).toContain('Producer 025 Ltd')
  })

  it('clamps to the previous page when the last case on page 2 is unassigned', async () => {
    const cases = Array.from({ length: 21 }, (_, index) =>
      makeAssignedToMeRecord(index + 1)
    )
    givenCases(cases)
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/unassign',
      `type=direct-producers&page=2&caseIds=${cases[20].id}`,
      cookie
    )
    givenCases(
      cases.map((c, index) =>
        index === 20
          ? {
              ...c,
              assignedToId: null,
              assignedToName: null
            }
          : c
      )
    )
    const { response: listRes } = await followRedirect(app, postRes, cookie)

    expect(postRes.headers.location).toBe(
      '/cases?type=direct-producers&tab=assigned-to-me&page=2'
    )
    expect(listRes.statusCode).toBe(200)
    expect(listRes.payload).toContain('1 submission unassigned')
    expect(listRes.payload).toContain('Producer 001 Ltd')
  })

  it('scopes unassignment flash banners to the submitted producer type and Assigned to me tab', async () => {
    const dpCase = makeAssignedToMeRecord(1)
    givenCases([dpCase])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/unassign',
      `type=direct-producers&page=1&caseIds=${dpCase.id}`,
      cookie
    )
    const afterPostCookie = app.nextCookie(postRes, cookie)
    const schemesRes = await app.get(
      '/cases?type=compliance-schemes&tab=assigned-to-me',
      afterPostCookie
    )
    const unassignedTabRes = await app.get(
      '/cases?type=direct-producers&tab=unassigned',
      app.nextCookie(schemesRes, afterPostCookie)
    )
    const matchingRes = await app.get(
      '/cases?type=direct-producers&tab=assigned-to-me',
      app.nextCookie(unassignedTabRes, afterPostCookie)
    )

    expect(schemesRes.payload).not.toContain('1 submission unassigned')
    expect(unassignedTabRes.payload).not.toContain('1 submission unassigned')
    expect(matchingRes.payload).toContain('1 submission unassigned')
  })

  it('shows two banners on partial failure when one case cannot be unassigned', async () => {
    const mineA = makeAssignedToMeRecord(1)
    const mineB = makeAssignedToMeRecord(2)
    const terminal = makeAssignedToMeRecord(3, {
      stateId: 'CANCELLED',
      isTerminal: true
    })
    givenCases([mineA, mineB, terminal])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/unassign',
      `type=direct-producers&page=1&caseIds=${mineA.id}&caseIds=${mineB.id}&caseIds=${terminal.id}`,
      cookie
    )
    const { response: listRes } = await followRedirect(app, postRes, cookie)

    const $ = cheerio.load(listRes.payload)
    expect($('.govuk-notification-banner')).toHaveLength(2)
    expect(listRes.payload).toContain('2 submissions unassigned')
    expect(listRes.payload).toContain('1 submission could not be unassigned')
  })

  it('shows only the important banner in plural when multiple cases fail to unassign', async () => {
    const terminalA = makeAssignedToMeRecord(1, {
      stateId: 'CANCELLED',
      isTerminal: true
    })
    const terminalB = makeAssignedToMeRecord(2, {
      stateId: 'ACCEPTED',
      isTerminal: true
    })
    givenCases([terminalA, terminalB])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/unassign',
      `type=direct-producers&page=1&caseIds=${terminalA.id}&caseIds=${terminalB.id}`,
      cookie
    )
    const { response: listRes } = await followRedirect(app, postRes, cookie)

    const $ = cheerio.load(listRes.payload)
    expect($('.govuk-notification-banner')).toHaveLength(1)
    expect(listRes.payload).not.toContain('submissions unassigned')
    expect(listRes.payload).toContain('2 submissions could not be unassigned')
  })

  it('sends deduplicated selected cases in a single POST /cases/unassign request and shows Unassigned on case detail', async () => {
    const scenario = mockScenario({
      organisations: [
        { name: 'Detail Unassign Producer Ltd', status: 'pending' }
      ]
    })
    applyScenario(scenario)
    const detailOrg = scenario.byName('Detail Unassign Producer Ltd')

    const cases = Array.from({ length: 10 }, (_, index) =>
      makeAssignedToMeRecord(index + 1, {
        ...(index === 0
          ? {
              orgId: detailOrg.organisationId,
              sourceSystemId: detailOrg.declarationId
            }
          : {})
      })
    )
    const store = givenCases(cases)
    const capturedBodies = []
    const capturedHeaders = []
    getMockServer().use(
      http.post(
        `${config.get('caseManagementApi.baseUrl')}/cases/unassign`,
        async ({ request }) => {
          const body = await request.json()
          capturedBodies.push(body)
          capturedHeaders.push({
            clientId: request.headers.get('x-cdp-client-id'),
            userId: request.headers.get('x-cdp-user-id'),
            nation: request.headers.get('x-cdp-user-nation')
          })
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
    const payload = `${cases.map((c) => `caseIds=${c.id}`).join('&')}&caseIds=${cases[0].id}`

    const postRes = await app.post(
      '/cases/unassign',
      `type=direct-producers&page=1&${payload}`,
      cookie
    )
    givenCases(
      cases.map((c) => ({
        ...c,
        assignedToId: null,
        assignedToName: null
      }))
    )
    const { response: listRes, cookie: listCookie } = await followRedirect(
      app,
      postRes,
      cookie
    )
    const detailRes = await app.get(`/cases/CSoC/${cases[0].id}`, listCookie)

    expect(capturedBodies).toHaveLength(1)
    expect(capturedBodies[0]).toEqual({
      caseIds: cases.map((c) => c.id),
      actorName: 'James Walker'
    })
    expect(capturedHeaders[0]).toEqual({
      clientId: 'frontend',
      userId: MOCK_AUTH_USER_OIDS.en,
      nation: 'ENGLAND'
    })
    expect(listRes.payload).toContain('10 submissions unassigned')
    expect(listRes.payload).toContain('Unassigned (10)')
    expect(detailRes.statusCode).toBe(200)
    expect(detailRes.payload).toContain(
      '<span class="govuk-hint">Unassigned</span>'
    )
  })
})
