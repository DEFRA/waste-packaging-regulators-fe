import { http, HttpResponse } from 'msw'

import { config } from '#config/config.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { getMockServer } from '#mocks/server.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import {
  followRedirect,
  givenCases,
  makeCaseRecord
} from '#test-helpers/cases-list.js'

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

function makeAssignedCase(index = 1, overrides = {}) {
  return makeCaseRecord(index, {
    assignedToId: MOCK_AUTH_USER_OIDS.en,
    assignedToName: 'James Walker',
    ...overrides
  })
}

describe('POST /cases/unassign validation and error handling', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
  })

  it.each(['direct-producers', 'compliance-schemes'])(
    'redirects with PRG validation error linked to first row checkbox for %s',
    async (type) => {
      const target = makeAssignedCase(1, {
        producerType:
          type === 'compliance-schemes'
            ? 'COMPLIANCE_SCHEME'
            : 'DIRECT_PRODUCER'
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

      const postRes = await app.post(
        '/cases/unassign',
        `type=${type}&page=1`,
        cookie
      )
      const { response: errorRes, cookie: errorCookie } = await followRedirect(
        app,
        postRes,
        cookie
      )
      const reloadRes = await app.get(postRes.headers.location, errorCookie)

      expect(unassignCalled).toBe(false)
      expect(postRes.statusCode).toBe(302)
      expect(postRes.headers.location).toBe(
        `/cases?type=${type}&tab=assigned-to-me`
      )
      expect(errorRes.statusCode).toBe(200)
      expect(errorRes.payload).toContain(
        'Error: View certificates and statements of compliance'
      )
      expect(errorRes.payload).toContain('There is a problem')
      expect(errorRes.payload).toContain(
        `<a href="#select-${target.id}">Select a submission to unassign</a>`
      )
      expect(errorRes.payload).toContain(
        '<p id="case-selection-error" class="govuk-error-message" tabindex="-1">'
      )
      expect(errorRes.payload).toContain(
        'aria-describedby="case-selection-error"'
      )
      expect(errorRes.payload).toContain(
        `href="/cases?type=${type}&amp;tab=assigned-to-me&amp;lang=cy"`
      )
      expect(reloadRes.payload).not.toContain('There is a problem')
    }
  )

  it('links error summary to #case-selection-error when no rows exist on Assigned to me', async () => {
    givenCases([])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/unassign',
      'type=direct-producers&page=1',
      cookie
    )
    const { response: errorRes } = await followRedirect(app, postRes, cookie)

    expect(errorRes.payload).toContain(
      '<a href="#case-selection-error">Select a submission to unassign</a>'
    )
  })

  it('scopes selection error to the submitted producer type and Assigned to me tab', async () => {
    const dpCase = makeAssignedCase(1)
    givenCases([dpCase])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/unassign',
      'type=direct-producers&page=1',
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

    expect(schemesRes.payload).not.toContain('There is a problem')
    expect(unassignedTabRes.payload).not.toContain('There is a problem')
    expect(matchingRes.payload).toContain('There is a problem')
  })

  it('preserves lang=cy and renders Welsh copy for unassignment strings', async () => {
    const target = makeAssignedCase(1)
    givenCases([target])
    const cookie = await app.signIn()

    const errorPost = await app.post(
      '/cases/unassign?lang=cy',
      'type=direct-producers&page=1',
      cookie
    )
    const { response: errorRes, cookie: errorCookie } = await followRedirect(
      app,
      errorPost,
      cookie
    )

    expect(errorPost.headers.location).toBe(
      '/cases?type=direct-producers&tab=assigned-to-me&lang=cy'
    )
    expect(errorRes.payload).toContain('Mae problem')
    expect(errorRes.payload).toContain('Gwall: Gweld tystysgrifau')
    expect(errorRes.payload).toContain(
      'Gwall: </span>Dewiswch gyflwyniad i&#39;w heb ei neilltuo'
    )

    const unassignPost = await app.post(
      '/cases/unassign?lang=cy',
      `type=direct-producers&page=1&caseIds=${target.id}`,
      errorCookie
    )
    const { response: listRes } = await followRedirect(
      app,
      unassignPost,
      errorCookie
    )

    expect(unassignPost.headers.location).toBe(
      '/cases?type=direct-producers&tab=assigned-to-me&lang=cy'
    )
    expect(listRes.payload).toContain('Llwyddiant')
    expect(listRes.payload).toContain('1 cyflwyniad heb ei neilltuo')
  })

  it('rejects invalid inputs, missing auth/CSRF, feature flag off, >100 caseIds and upstream errors', async () => {
    config.set('caseManagement.enabled', false)
    const flagOffRes = await app.post(
      '/cases/unassign',
      'type=direct-producers'
    )
    expect(flagOffRes.statusCode).toBe(404)
    config.set('caseManagement.enabled', true)

    getRegulatorCaseManagementNation.mockReturnValueOnce(null)
    const unmappedRes = await app.post(
      '/cases/unassign',
      'type=direct-producers'
    )
    expect(unmappedRes.statusCode).toBe(403)

    const invalidTypeRes = await app.post('/cases/unassign', 'type=everyone')
    expect(invalidTypeRes.statusCode).toBe(400)

    const invalidPageRes = await app.post(
      '/cases/unassign',
      'type=direct-producers&page=bad!page'
    )
    expect(invalidPageRes.statusCode).toBe(400)

    const tooManyIds = Array.from(
      { length: 101 },
      (_, index) => `caseIds=case-${index}`
    ).join('&')
    const tooManyRes = await app.post(
      '/cases/unassign',
      `type=direct-producers&page=1&${tooManyIds}`
    )
    expect(tooManyRes.statusCode).toBe(400)

    const overMaxIdRes = await app.post(
      '/cases/unassign',
      `type=direct-producers&page=1&caseIds=${'x'.repeat(129)}`
    )
    expect(overMaxIdRes.statusCode).toBe(400)

    givenCases([makeAssignedCase(1)])
    const overMaxPagePost = await app.post(
      '/cases/unassign',
      'type=direct-producers&page=1001'
    )
    expect(overMaxPagePost.statusCode).toBe(302)
    expect(overMaxPagePost.headers.location).toBe(
      '/cases?type=direct-producers&tab=assigned-to-me&page=1000'
    )
    const { response: clampedRes } = await followRedirect(
      app,
      overMaxPagePost,
      app.authCookie
    )
    expect(clampedRes.statusCode).toBe(200)

    const noCsrfRes = await app.rawInject({
      method: 'POST',
      url: '/cases/unassign',
      payload: 'type=direct-producers',
      headers: { 'content-type': 'application/x-www-form-urlencoded' }
    })
    expect(noCsrfRes.statusCode).toBe(403)

    const target = makeAssignedCase(1)
    givenCases([target])
    getMockServer().use(
      http.post(
        `${config.get('caseManagementApi.baseUrl')}/cases/unassign`,
        () => new HttpResponse(null, { status: 500 })
      )
    )
    const upstreamErrRes = await app.post(
      '/cases/unassign',
      `type=direct-producers&caseIds=${target.id}`
    )
    expect(upstreamErrRes.statusCode).toBe(500)
    expect(upstreamErrRes.payload).toContain(
      'Sorry, there is a problem with the service'
    )

    getMockServer().use(
      http.post(
        `${config.get('caseManagementApi.baseUrl')}/cases/unassign`,
        () => new HttpResponse(null, { status: 503 })
      )
    )
    const unavailableRes = await app.post(
      '/cases/unassign',
      `type=direct-producers&caseIds=${target.id}`
    )
    expect(unavailableRes.statusCode).toBe(503)
    expect(unavailableRes.payload).toContain(
      'Sorry, the service is unavailable'
    )
  })
})

describe('GET /cases/unassign post-reauthentication redirect', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
  })

  it.each(['direct-producers', 'compliance-schemes'])(
    'shows a warning on Assigned to me (%s) after an expired-session POST re-authenticates, preserving page and without calling unassign API',
    async (type) => {
      const producerType =
        type === 'compliance-schemes' ? 'COMPLIANCE_SCHEME' : 'DIRECT_PRODUCER'
      const cases = Array.from({ length: 21 }, (_, index) =>
        makeAssignedCase(index + 1, { producerType })
      )
      givenCases(cases)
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
      const anonCookie = await app.anonCrumb()
      const actionPath = `/cases/unassign?type=${type}&page=2`

      const unauthPost = await app.post(
        actionPath,
        `type=${type}&page=2&caseIds=${cases[20].id}`,
        anonCookie
      )
      expect(unauthPost.statusCode).toBe(302)
      expect(unauthPost.headers.location).toBe('/signin-oidc')
      const afterUnauth = app.nextCookie(unauthPost, anonCookie)

      const signinRes = await app.server.inject({
        method: 'GET',
        url: '/signin-oidc',
        headers: { cookie: afterUnauth }
      })
      expect(signinRes.statusCode).toBe(302)
      expect(signinRes.headers.location).toBe(actionPath)
      const signedInCookie = app.nextCookie(signinRes, afterUnauth)

      const unassignGetRes = await app.get(
        signinRes.headers.location,
        signedInCookie
      )
      expect(unassignGetRes.statusCode).toBe(302)
      expect(unassignGetRes.headers.location).toBe(
        `/cases?type=${type}&tab=assigned-to-me&page=2`
      )

      const { response: casesRes, cookie: reloadCookie } = await followRedirect(
        app,
        unassignGetRes,
        signedInCookie
      )
      expect(unassignCalled).toBe(false)
      expect(casesRes.statusCode).toBe(200)
      expect(casesRes.payload).toContain('Important')
      expect(casesRes.payload).toContain(
        'Your session was refreshed and no submissions were unassigned. Select the submissions and try again.'
      )
      expect(casesRes.payload).toContain('aria-current="page"')
      expect(casesRes.payload).toContain(
        cases[20].displayData.organisationName.value
      )

      const reloadRes = await app.get(
        unassignGetRes.headers.location,
        reloadCookie
      )
      expect(reloadRes.payload).not.toContain(
        'Your session was refreshed and no submissions were unassigned'
      )
    }
  )

  it('preserves lang=cy and forwarded prefix on GET /cases/unassign', async () => {
    givenCases([makeAssignedCase(1)])
    const cookie = await app.signIn()

    const welshRes = await app.get(
      '/cases/unassign?type=direct-producers&lang=cy',
      cookie
    )
    expect(welshRes.statusCode).toBe(302)
    expect(welshRes.headers.location).toBe(
      '/cases?type=direct-producers&tab=assigned-to-me&lang=cy'
    )
    const { response: welshCasesRes } = await followRedirect(
      app,
      welshRes,
      cookie
    )
    expect(welshCasesRes.payload).toContain('Pwysig')
    expect(welshCasesRes.payload).toContain(
      'Your session was refreshed and no submissions were unassigned. Select the submissions and try again.'
    )

    const prefixedRes = await app.get(
      '/certificates-of-compliance/cases/unassign',
      cookie
    )
    expect(prefixedRes.statusCode).toBe(302)
    expect(prefixedRes.headers.location).toBe(
      '/certificates-of-compliance/cases?type=direct-producers&tab=assigned-to-me'
    )
  })

  it('enforces feature flag, valid type/page/lang query and mapped regulator nation on GET /cases/unassign', async () => {
    config.set('caseManagement.enabled', false)
    const flagOffRes = await app.get('/cases/unassign')
    expect(flagOffRes.statusCode).toBe(404)
    config.set('caseManagement.enabled', true)

    const badTypeRes = await app.get('/cases/unassign?type=everyone')
    expect(badTypeRes.statusCode).toBe(400)

    const badPageRes = await app.get('/cases/unassign?page=bad!page')
    expect(badPageRes.statusCode).toBe(400)

    const badLangRes = await app.get('/cases/unassign?lang=bad!lang')
    expect(badLangRes.statusCode).toBe(400)

    getRegulatorCaseManagementNation.mockReturnValueOnce(null)
    const unmappedRes = await app.get('/cases/unassign')
    expect(unmappedRes.statusCode).toBe(403)
  })
})
