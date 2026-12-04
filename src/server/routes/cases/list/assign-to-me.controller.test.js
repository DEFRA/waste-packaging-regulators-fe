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

describe('POST /cases/assign-to-me', () => {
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
    'assigns one %s case to the signed-in regulator and stays on Unassigned (Scenario 1)',
    async (type, producerType) => {
      const target = makeCaseRecord(1, { producerType })
      const remaining = makeCaseRecord(2, { producerType })
      givenCases([target, remaining])
      const cookie = await app.signIn()

      const postRes = await app.post(
        '/cases/assign-to-me',
        `type=${type}&page=1&caseIds=${target.id}`,
        cookie
      )
      givenCases([
        {
          ...target,
          assignedToId: MOCK_AUTH_USER_OIDS.en,
          assignedToName: 'James Walker'
        },
        remaining
      ])
      const { response: listRes, cookie: listCookie } = await followRedirect(
        app,
        postRes,
        cookie
      )
      const reloadRes = await app.get(postRes.headers.location, listCookie)
      const assignedTabRes = await app.get(
        `/cases?type=${type}&tab=assigned-to-me`,
        app.nextCookie(reloadRes, listCookie)
      )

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
      const cases = [1, 2, 3, 4].map((index) =>
        makeCaseRecord(index, { producerType })
      )
      givenCases(cases)
      const cookie = await app.signIn()
      const selected = cases
        .slice(0, 3)
        .map((c) => `caseIds=${c.id}`)
        .join('&')

      const postRes = await app.post(
        '/cases/assign-to-me',
        `type=${type}&page=1&${selected}`,
        cookie
      )
      givenCases([
        ...cases.slice(0, 3).map((c) => ({
          ...c,
          assignedToId: MOCK_AUTH_USER_OIDS.en,
          assignedToName: 'James Walker'
        })),
        cases[3]
      ])
      const { response: listRes } = await followRedirect(app, postRes, cookie)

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
    const cases = Array.from({ length: 25 }, (_, index) =>
      makeCaseRecord(index + 1)
    )
    givenCases(cases)
    const cookie = await app.signIn()
    const page1Ids = cases
      .slice(0, 20)
      .map((c) => `caseIds=${c.id}`)
      .join('&')

    const postRes = await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=1&${page1Ids}`,
      cookie
    )
    givenCases(
      cases.map((c, index) =>
        index < 20
          ? {
              ...c,
              assignedToId: MOCK_AUTH_USER_OIDS.en,
              assignedToName: 'James Walker'
            }
          : c
      )
    )
    const { response: listRes } = await followRedirect(app, postRes, cookie)

    expect(listRes.payload).toContain('20 submissions assigned to you')
    expect(listRes.payload).toContain('Unassigned (5)')
    expect(listRes.payload).toContain('Assigned to me (20)')
    expect(listRes.payload).toContain('Producer 021 Ltd')
    expect(listRes.payload).toContain('Producer 025 Ltd')
  })

  it('clamps to the previous page when the last case on page 2 is assigned', async () => {
    const cases = Array.from({ length: 21 }, (_, index) =>
      makeCaseRecord(index + 1)
    )
    givenCases(cases)
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=2&caseIds=${cases[20].id}`,
      cookie
    )
    givenCases(
      cases.map((c, index) =>
        index === 20
          ? {
              ...c,
              assignedToId: MOCK_AUTH_USER_OIDS.en,
              assignedToName: 'James Walker'
            }
          : c
      )
    )
    const { response: listRes } = await followRedirect(app, postRes, cookie)

    expect(postRes.headers.location).toBe(
      '/cases?type=direct-producers&tab=unassigned&page=2'
    )
    expect(listRes.statusCode).toBe(200)
    expect(listRes.payload).toContain('1 submission assigned to you')
    expect(listRes.payload).toContain('Producer 001 Ltd')
  })

  it('scopes assignment flash banners to the submitted producer type and Unassigned tab', async () => {
    const dpCase = makeCaseRecord(1)
    givenCases([dpCase])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=1&caseIds=${dpCase.id}`,
      cookie
    )
    const afterPostCookie = app.nextCookie(postRes, cookie)
    const schemesRes = await app.get(
      '/cases?type=compliance-schemes&tab=unassigned',
      afterPostCookie
    )
    const assignedTabRes = await app.get(
      '/cases?type=direct-producers&tab=assigned-to-me',
      app.nextCookie(schemesRes, afterPostCookie)
    )
    const matchingRes = await app.get(
      '/cases?type=direct-producers&tab=unassigned',
      app.nextCookie(assignedTabRes, afterPostCookie)
    )

    expect(schemesRes.payload).not.toContain('1 submission assigned to you')
    expect(assignedTabRes.payload).not.toContain('1 submission assigned to you')
    expect(matchingRes.payload).toContain('1 submission assigned to you')
  })

  it('shows two banners on partial failure when one case was already assigned (Scenario 5)', async () => {
    const openA = makeCaseRecord(1)
    const openB = makeCaseRecord(2)
    const alreadyAssigned = makeCaseRecord(3, {
      assignedToId: 'caseworker-2',
      assignedToName: 'Jason Smith'
    })
    const store = givenCases([openA, openB, alreadyAssigned])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=1&caseIds=${openA.id}&caseIds=${openB.id}&caseIds=${alreadyAssigned.id}`,
      cookie
    )
    const { response: listRes } = await followRedirect(app, postRes, cookie)

    const $ = cheerio.load(listRes.payload)
    expect($('.govuk-notification-banner')).toHaveLength(2)
    expect(listRes.payload).toContain('2 submissions assigned to you')
    expect(listRes.payload).toContain(
      '1 submission could not be assigned because it has already been assigned'
    )
    expect(store.getCaseById(alreadyAssigned.id, 'ENGLAND').assignedToId).toBe(
      'caseworker-2'
    )
    expect(
      store.getCaseById(alreadyAssigned.id, 'ENGLAND').assignedToName
    ).toBe('Jason Smith')
    expect(store.getCaseById(openA.id, 'ENGLAND').assignedToId).toBeNull()
  })

  it('shows only the important banner in plural when multiple cases are already assigned', async () => {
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

    const postRes = await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=1&caseIds=${takenA.id}&caseIds=${takenB.id}`,
      cookie
    )
    const { response: listRes } = await followRedirect(app, postRes, cookie)

    const $ = cheerio.load(listRes.payload)
    expect($('.govuk-notification-banner')).toHaveLength(1)
    expect(listRes.payload).not.toContain('assigned to you')
    expect(listRes.payload).toContain(
      '2 submissions could not be assigned because they have already been assigned'
    )
  })

  it('shows multi-line failure banner when both already-assigned and other failure reasons occur', async () => {
    const alreadyAssigned = makeCaseRecord(1, {
      assignedToId: 'caseworker-2',
      assignedToName: 'Jason Smith'
    })
    const terminal = makeCaseRecord(2, {
      stateId: 'ACCEPTED',
      isTerminal: true
    })
    givenCases([alreadyAssigned, terminal])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=1&caseIds=${alreadyAssigned.id}&caseIds=${terminal.id}`,
      cookie
    )
    const { response: listRes } = await followRedirect(app, postRes, cookie)

    const $ = cheerio.load(listRes.payload)
    expect($('.govuk-notification-banner')).toHaveLength(1)
    expect($('.govuk-notification-banner__heading').text()).toContain(
      '1 submission could not be assigned because it has already been assigned'
    )
    expect($('.govuk-notification-banner__content .govuk-body').text()).toBe(
      '1 submission could not be assigned'
    )
  })

  it('sends regulator identity and renders assignment history on the detail page (Scenario 6)', async () => {
    const target = makeCaseRecord(1)
    const store = givenCases([target])
    let assignResponseBody
    getMockServer().use(
      http.post(
        `${config.get('caseManagementApi.baseUrl')}/cases/assign`,
        async ({ request }) => {
          const body = await request.json()
          const result = store.assignCases(body, {
            userId: request.headers.get('x-cdp-user-id'),
            nation: request.headers.get('x-cdp-user-nation')
          })
          assignResponseBody = {
            assigned: result.assigned,
            failed: result.failed
          }
          return HttpResponse.json(assignResponseBody)
        }
      )
    )
    const cookie = await app.signIn()

    await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=1&caseIds=${target.id}`,
      cookie
    )
    const [assignedItem] = assignResponseBody.assigned
    expect(assignedItem.assignedToId).toBe(MOCK_AUTH_USER_OIDS.en)
    expect(assignedItem.assignedToName).toBe('James Walker')
    expect(assignedItem.assignedAt).toBeTruthy()

    givenCases([
      {
        ...target,
        assignedToId: MOCK_AUTH_USER_OIDS.en,
        assignedToName: 'James Walker',
        assignedAt: assignedItem.assignedAt,
        timeline: [
          {
            id: 'tl-assigned-1',
            action: 'assigned',
            actionDisplayName: 'Assigned',
            performedAt: assignedItem.assignedAt,
            performedById: MOCK_AUTH_USER_OIDS.en,
            performedByName: 'James Walker',
            details: {}
          },
          ...target.timeline
        ]
      }
    ])
    const detailRes = await app.get(`/cases/CSoC/${target.id}`, cookie)

    expect(detailRes.statusCode).toBe(200)
    expect(detailRes.payload).toContain('James Walker')
  })

  it('sends deduplicated selected cases in a single POST /cases/assign request (Scenario 8)', async () => {
    const cases = Array.from({ length: 10 }, (_, index) =>
      makeCaseRecord(index + 1)
    )
    const store = givenCases(cases)
    const capturedBodies = []
    getMockServer().use(
      http.post(
        `${config.get('caseManagementApi.baseUrl')}/cases/assign`,
        async ({ request }) => {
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
        }
      )
    )
    const cookie = await app.signIn()
    const payload = `${cases.map((c) => `caseIds=${c.id}`).join('&')}&caseIds=${cases[0].id}`

    const postRes = await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=1&${payload}`,
      cookie
    )
    givenCases(
      cases.map((c) => ({
        ...c,
        assignedToId: MOCK_AUTH_USER_OIDS.en,
        assignedToName: 'James Walker'
      }))
    )
    const { response: listRes } = await followRedirect(app, postRes, cookie)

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
})
