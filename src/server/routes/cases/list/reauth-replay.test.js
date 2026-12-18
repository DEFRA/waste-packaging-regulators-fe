import { randomUUID } from 'node:crypto'
import * as cheerio from 'cheerio'
import { http, HttpResponse } from 'msw'

import { config } from '#config/config.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { getMockServer } from '#mocks/server.js'
import {
  followRedirect,
  givenCases,
  makeCaseRecord
} from '#test-helpers/cases-list.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'

const SESSION_REFRESH_WARNING =
  'Your session was refreshed and no submissions were'

function extractFormState(html, actionPathPrefix) {
  const $ = cheerio.load(html)
  const form = $(`form[action^="${actionPathPrefix}"]`)
  return {
    action: form.attr('action'),
    actorToken: form.find('input[name="actorToken"]').attr('value')
  }
}

function dropSessionCookie(cookieHeader) {
  return (cookieHeader ?? '')
    .split('; ')
    .filter((pair) => pair && !pair.startsWith('session='))
    .join('; ')
}

function assigneeForTab(tab) {
  switch (tab) {
    case 'unassigned':
      return {}
    case 'assigned-to-me':
      return {
        assignedToId: MOCK_AUTH_USER_OIDS.en,
        assignedToName: 'James Walker'
      }
    case 'assigned-to-team':
      return { assignedToId: randomUUID(), assignedToName: 'Test Colleague A' }
    default:
      throw new Error(`No assignee for tab '${tab}'`)
  }
}

function makeCasesForTab(producerType, tab, count = 21) {
  const assignee = assigneeForTab(tab)
  return Array.from({ length: count }, (_, index) =>
    makeCaseRecord(index + 1, { producerType, ...assignee })
  )
}

function spyCaseMutationApi(store, apiPath, methodName) {
  const requests = []
  getMockServer().use(
    http.post(
      `${config.get('caseManagementApi.baseUrl')}${apiPath}`,
      async ({ request }) => {
        const body = await request.json()
        requests.push({
          body,
          userId: request.headers.get('x-cdp-user-id'),
          nation: request.headers.get('x-cdp-user-nation')
        })
        const result = store[methodName](body, {
          userId: request.headers.get('x-cdp-user-id'),
          nation: request.headers.get('x-cdp-user-nation')
        })
        const key = methodName === 'assignCases' ? 'assigned' : 'unassigned'
        return HttpResponse.json({
          [key]: result[key],
          failed: result.failed
        })
      }
    )
  )
  return requests
}

async function renderFormAndSimulateExpiry(app, listUrl, actionPrefix) {
  const signedInCookie = await app.signIn()
  const listRes = await app.get(listUrl, signedInCookie)
  const { action, actorToken } = extractFormState(listRes.payload, actionPrefix)
  return {
    action,
    actorToken,
    expiredCookie: dropSessionCookie(app.nextCookie(listRes, signedInCookie))
  }
}

async function submitPostThroughSignin(app, url, payload, expiredCookie) {
  const unauthPost = await app.post(url, payload, expiredCookie)
  expect(unauthPost.statusCode).toBe(302)
  expect(unauthPost.headers.location).toBe('/signin-oidc')
  const afterUnauthCookie = app.nextCookie(unauthPost, expiredCookie)

  const signinRes = await app.server.inject({
    method: 'GET',
    url: '/signin-oidc',
    headers: { cookie: afterUnauthCookie }
  })
  expect(signinRes.statusCode).toBe(302)
  expect(signinRes.headers.location).toBe(url)

  const signedInCookie = app.nextCookie(signinRes, afterUnauthCookie)
  const actionGetRes = await app.get(signinRes.headers.location, signedInCookie)
  return { actionGetRes, signedInCookie }
}

describe('POST /cases bulk action replay after B2C re-authentication', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
    config.set('mockAuthUser', 'en')
  })

  afterEach(() => {
    config.set('mockAuthUser', 'en')
    config.set('caseManagement.enabled', false)
  })

  it.each([
    {
      name: 'assign-to-me',
      tab: 'unassigned',
      actionPrefix: '/cases/assign-to-me',
      actionTabParam: '',
      apiPath: '/cases/assign',
      storeMethod: 'assignCases',
      expectedBanner: '1 submission assigned to you'
    },
    {
      name: 'unassign',
      tab: 'assigned-to-me',
      actionPrefix: '/cases/unassign',
      actionTabParam: '&tab=assigned-to-me',
      apiPath: '/cases/unassign',
      storeMethod: 'unassignCases',
      expectedBanner: '1 submission unassigned'
    },
    {
      name: 'unassign from Assigned to team',
      tab: 'assigned-to-team',
      actionPrefix: '/cases/unassign',
      actionTabParam: '&tab=assigned-to-team',
      apiPath: '/cases/unassign',
      storeMethod: 'unassignCases',
      expectedBanner: '1 submission unassigned'
    }
  ])(
    'auto-executes $name once after expired-session re-authentication and falls back on reload',
    async ({
      tab,
      actionPrefix,
      actionTabParam,
      apiPath,
      storeMethod,
      expectedBanner
    }) => {
      for (const [type, producerType] of [
        ['direct-producers', 'DIRECT_PRODUCER'],
        ['compliance-schemes', 'COMPLIANCE_SCHEME']
      ]) {
        const cases = makeCasesForTab(producerType, tab)
        const store = givenCases(cases)
        const apiRequests = spyCaseMutationApi(store, apiPath, storeMethod)
        const target = cases[20]

        const { action, actorToken, expiredCookie } =
          await renderFormAndSimulateExpiry(
            app,
            `/cases?type=${type}&tab=${tab}&page=2`,
            actionPrefix
          )

        expect(action).toBe(
          `${actionPrefix}?type=${type}${actionTabParam}&page=2`
        )
        expect(actorToken).toBeTruthy()

        const { actionGetRes, signedInCookie } = await submitPostThroughSignin(
          app,
          action,
          `type=${type}&page=2&caseIds=${target.id}&actorToken=${encodeURIComponent(actorToken)}`,
          expiredCookie
        )

        expect(actionGetRes.statusCode).toBe(302)
        expect(actionGetRes.headers.location).toBe(
          `/cases?type=${type}&tab=${tab}&page=2`
        )
        expect(apiRequests).toHaveLength(1)
        expect(apiRequests[0].body.caseIds).toEqual([target.id])
        expect(apiRequests[0].userId).toBe(MOCK_AUTH_USER_OIDS.en)

        const { response: listRes, cookie: afterListCookie } =
          await followRedirect(app, actionGetRes, signedInCookie)
        expect(listRes.statusCode).toBe(200)
        expect(listRes.payload).toContain(expectedBanner)
        expect(listRes.payload).not.toContain(SESSION_REFRESH_WARNING)

        const replayGetRes = await app.get(action, afterListCookie)
        expect(replayGetRes.statusCode).toBe(302)
        expect(apiRequests).toHaveLength(1)

        const { response: fallbackListRes } = await followRedirect(
          app,
          replayGetRes,
          afterListCookie
        )
        expect(fallbackListRes.payload).toContain('Important')
        expect(fallbackListRes.payload).toContain(SESSION_REFRESH_WARNING)
      }
    }
  )

  it.each([
    {
      tab: 'unassigned',
      actionPrefix: '/cases/assign-to-me',
      apiPath: '/cases/assign',
      storeMethod: 'assignCases',
      expectedError: 'Select a submission to assign'
    },
    {
      tab: 'assigned-to-me',
      actionPrefix: '/cases/unassign',
      apiPath: '/cases/unassign',
      storeMethod: 'unassignCases',
      expectedError: 'Select a submission to unassign'
    },
    {
      tab: 'assigned-to-team',
      actionPrefix: '/cases/unassign',
      apiPath: '/cases/unassign',
      storeMethod: 'unassignCases',
      expectedError: 'Select a submission to unassign'
    }
  ])(
    'preserves empty-selection validation error on $actionPrefix across re-authentication',
    async ({ tab, actionPrefix, apiPath, storeMethod, expectedError }) => {
      const cases = makeCasesForTab('DIRECT_PRODUCER', tab, 1)
      const store = givenCases(cases)
      const apiRequests = spyCaseMutationApi(store, apiPath, storeMethod)

      const { action, actorToken, expiredCookie } =
        await renderFormAndSimulateExpiry(
          app,
          `/cases?type=direct-producers&tab=${tab}`,
          actionPrefix
        )

      const { actionGetRes, signedInCookie } = await submitPostThroughSignin(
        app,
        action,
        `type=direct-producers&page=1&actorToken=${encodeURIComponent(actorToken)}`,
        expiredCookie
      )

      const { response: listRes } = await followRedirect(
        app,
        actionGetRes,
        signedInCookie
      )
      expect(apiRequests).toHaveLength(0)
      expect(listRes.payload).toContain('There is a problem')
      expect(listRes.payload).toContain(
        `<a href="#select-${cases[0].id}">${expectedError}</a>`
      )
    }
  )

  it('refuses to replay and shows warning when a different regulator signs back in', async () => {
    const cases = makeCasesForTab('DIRECT_PRODUCER', 'unassigned', 1)
    const store = givenCases(cases)
    const apiRequests = spyCaseMutationApi(
      store,
      '/cases/assign',
      'assignCases'
    )

    const { action, actorToken, expiredCookie } =
      await renderFormAndSimulateExpiry(
        app,
        '/cases?type=direct-producers&tab=unassigned',
        '/cases/assign-to-me'
      )

    config.set('mockAuthUser', 'cy')
    const { actionGetRes, signedInCookie } = await submitPostThroughSignin(
      app,
      action,
      `type=direct-producers&page=1&caseIds=${cases[0].id}&actorToken=${encodeURIComponent(actorToken)}`,
      expiredCookie
    )
    const { response: listRes } = await followRedirect(
      app,
      actionGetRes,
      signedInCookie
    )

    expect(apiRequests).toHaveLength(0)
    expect(listRes.statusCode).toBe(200)
    expect(listRes.payload).toContain('Important')
    expect(listRes.payload).toContain(
      'Your session was refreshed and no submissions were assigned. Select the submissions and try again.'
    )
  })

  it('does not stash or replay when actorToken is tampered, and enforces CSRF and payload validation on expired POSTs', async () => {
    const target = makeCaseRecord(1)
    const store = givenCases([target])
    const apiRequests = spyCaseMutationApi(
      store,
      '/cases/assign',
      'assignCases'
    )

    const { action, actorToken, expiredCookie } =
      await renderFormAndSimulateExpiry(
        app,
        '/cases?type=direct-producers&tab=unassigned',
        '/cases/assign-to-me'
      )

    const noCsrfRes = await app.rawInject({
      method: 'POST',
      url: action,
      payload: `type=direct-producers&caseIds=${target.id}&actorToken=${encodeURIComponent(actorToken)}`,
      headers: {
        cookie: expiredCookie,
        'content-type': 'application/x-www-form-urlencoded'
      }
    })
    expect(noCsrfRes.statusCode).toBe(403)

    const invalidTypeRes = await app.post(
      action,
      `type=everyone&caseIds=${target.id}&actorToken=${encodeURIComponent(actorToken)}`,
      expiredCookie
    )
    expect(invalidTypeRes.statusCode).toBe(400)

    const tooManyIds = Array.from(
      { length: 101 },
      (_, index) => `caseIds=case-${index}`
    ).join('&')
    const tooManyRes = await app.post(
      action,
      `type=direct-producers&${tooManyIds}&actorToken=${encodeURIComponent(actorToken)}`,
      expiredCookie
    )
    expect(tooManyRes.statusCode).toBe(400)

    const tamperedToken = `${actorToken.slice(0, -1)}${actorToken.endsWith('a') ? 'b' : 'a'}`
    const { actionGetRes, signedInCookie } = await submitPostThroughSignin(
      app,
      action,
      `type=direct-producers&page=1&caseIds=${target.id}&actorToken=${encodeURIComponent(tamperedToken)}`,
      expiredCookie
    )
    const { response: listRes } = await followRedirect(
      app,
      actionGetRes,
      signedInCookie
    )

    expect(apiRequests).toHaveLength(0)
    expect(listRes.payload).toContain('Important')
    expect(listRes.payload).toContain(
      'Your session was refreshed and no submissions were assigned. Select the submissions and try again.'
    )
  })

  it('clears a previously stashed pending action when a later expired POST has an invalid actorToken', async () => {
    const target = makeCaseRecord(1)
    const store = givenCases([target])
    const apiRequests = spyCaseMutationApi(
      store,
      '/cases/assign',
      'assignCases'
    )

    const { action, actorToken, expiredCookie } =
      await renderFormAndSimulateExpiry(
        app,
        '/cases?type=direct-producers&tab=unassigned',
        '/cases/assign-to-me'
      )

    const firstExpiredPost = await app.post(
      action,
      `type=direct-producers&page=1&caseIds=${target.id}&actorToken=${encodeURIComponent(actorToken)}`,
      expiredCookie
    )
    expect(firstExpiredPost.statusCode).toBe(302)
    expect(firstExpiredPost.headers.location).toBe('/signin-oidc')
    const afterFirstCookie = app.nextCookie(firstExpiredPost, expiredCookie)

    const { actionGetRes, signedInCookie } = await submitPostThroughSignin(
      app,
      action,
      `type=direct-producers&page=1&caseIds=${target.id}&actorToken=invalid`,
      afterFirstCookie
    )
    const { response: listRes } = await followRedirect(
      app,
      actionGetRes,
      signedInCookie
    )

    expect(apiRequests).toHaveLength(0)
    expect(listRes.payload).toContain('Important')
    expect(listRes.payload).toContain(
      'Your session was refreshed and no submissions were assigned. Select the submissions and try again.'
    )
  })
})
