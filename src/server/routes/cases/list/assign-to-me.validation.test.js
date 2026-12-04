import { http, HttpResponse } from 'msw'

import { config } from '#config/config.js'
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

describe('POST /cases/assign-to-me validation and error handling', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
  })

  it.each(['direct-producers', 'compliance-schemes'])(
    'redirects with PRG validation error linked to first row checkbox for %s (Scenario 4)',
    async (type) => {
      const target = makeCaseRecord(1, {
        producerType:
          type === 'compliance-schemes'
            ? 'COMPLIANCE_SCHEME'
            : 'DIRECT_PRODUCER'
      })
      givenCases([target])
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

      const postRes = await app.post(
        '/cases/assign-to-me',
        `type=${type}&page=1`,
        cookie
      )
      const { response: errorRes, cookie: errorCookie } = await followRedirect(
        app,
        postRes,
        cookie
      )
      const reloadRes = await app.get(postRes.headers.location, errorCookie)

      expect(assignCalled).toBe(false)
      expect(postRes.statusCode).toBe(302)
      expect(postRes.headers.location).toBe(
        `/cases?type=${type}&tab=unassigned`
      )
      expect(errorRes.statusCode).toBe(200)
      expect(errorRes.payload).toContain(
        'Error: View certificates and statements of compliance'
      )
      expect(errorRes.payload).toContain('There is a problem')
      expect(errorRes.payload).toContain(
        `<a href="#select-${target.id}">Select a submission to assign to you</a>`
      )
      expect(errorRes.payload).toContain(
        '<p id="case-selection-error" class="govuk-error-message" tabindex="-1">'
      )
      expect(errorRes.payload).toContain(
        'aria-describedby="case-selection-error"'
      )
      expect(errorRes.payload).toContain(
        `href="/cases?type=${type}&amp;tab=unassigned&amp;lang=cy"`
      )
      expect(reloadRes.payload).not.toContain('There is a problem')
    }
  )

  it('links error summary to #case-selection-error when no rows exist on Unassigned', async () => {
    givenCases([])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/assign-to-me',
      'type=direct-producers&page=1',
      cookie
    )
    const { response: errorRes } = await followRedirect(app, postRes, cookie)

    expect(errorRes.payload).toContain(
      '<a href="#case-selection-error">Select a submission to assign to you</a>'
    )
  })

  it('scopes selection error to the submitted producer type and Unassigned tab', async () => {
    const dpCase = makeCaseRecord(1)
    givenCases([dpCase])
    const cookie = await app.signIn()

    const postRes = await app.post(
      '/cases/assign-to-me',
      'type=direct-producers&page=1',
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

    expect(schemesRes.payload).not.toContain('There is a problem')
    expect(assignedTabRes.payload).not.toContain('There is a problem')
    expect(matchingRes.payload).toContain('There is a problem')
  })

  it('preserves lang=cy and falls back to English copy for untranslated assignment strings', async () => {
    const target = makeCaseRecord(1)
    givenCases([target])
    const cookie = await app.signIn()

    const errorPost = await app.post(
      '/cases/assign-to-me?lang=cy',
      'type=direct-producers&page=1',
      cookie
    )
    const { response: errorRes, cookie: errorCookie } = await followRedirect(
      app,
      errorPost,
      cookie
    )

    expect(errorPost.headers.location).toBe(
      '/cases?type=direct-producers&tab=unassigned&lang=cy'
    )
    expect(errorRes.payload).toContain('Mae problem')
    expect(errorRes.payload).toContain('Gwall: Gweld tystysgrifau')
    expect(errorRes.payload).toContain('Gwall: </span>Select a submission')
    expect(errorRes.payload).toContain('Select a submission to assign to you')

    const assignPost = await app.post(
      '/cases/assign-to-me?lang=cy',
      `type=direct-producers&page=1&caseIds=${target.id}`,
      errorCookie
    )
    const { response: listRes } = await followRedirect(
      app,
      assignPost,
      errorCookie
    )

    expect(assignPost.headers.location).toBe(
      '/cases?type=direct-producers&tab=unassigned&lang=cy'
    )
    expect(listRes.payload).toContain('Success')
    expect(listRes.payload).toContain('1 submission assigned to you')
  })

  it('rejects invalid inputs, missing auth/CSRF, feature flag off, and >100 caseIds before calling the API', async () => {
    config.set('caseManagement.enabled', false)
    const flagOffRes = await app.post(
      '/cases/assign-to-me',
      'type=direct-producers'
    )
    expect(flagOffRes.statusCode).toBe(404)
    config.set('caseManagement.enabled', true)

    getRegulatorCaseManagementNation.mockReturnValueOnce(null)
    const unmappedRes = await app.post(
      '/cases/assign-to-me',
      'type=direct-producers'
    )
    expect(unmappedRes.statusCode).toBe(403)

    const invalidTypeRes = await app.post(
      '/cases/assign-to-me',
      'type=everyone'
    )
    expect(invalidTypeRes.statusCode).toBe(400)

    const invalidPageRes = await app.post(
      '/cases/assign-to-me',
      'type=direct-producers&page=bad!page'
    )
    expect(invalidPageRes.statusCode).toBe(400)

    const tooManyIds = Array.from(
      { length: 101 },
      (_, index) => `caseIds=case-${index}`
    ).join('&')
    const tooManyRes = await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=1&${tooManyIds}`
    )
    expect(tooManyRes.statusCode).toBe(400)

    const overMaxIdRes = await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=1&caseIds=${'x'.repeat(129)}`
    )
    expect(overMaxIdRes.statusCode).toBe(400)

    givenCases([makeCaseRecord(1)])
    const overMaxPagePost = await app.post(
      '/cases/assign-to-me',
      'type=direct-producers&page=1001'
    )
    expect(overMaxPagePost.statusCode).toBe(302)
    expect(overMaxPagePost.headers.location).toBe(
      '/cases?type=direct-producers&tab=unassigned&page=1000'
    )
    const { response: clampedRes } = await followRedirect(
      app,
      overMaxPagePost,
      app.authCookie
    )
    expect(clampedRes.statusCode).toBe(200)

    const noCsrfRes = await app.rawInject({
      method: 'POST',
      url: '/cases/assign-to-me',
      payload: 'type=direct-producers',
      headers: { 'content-type': 'application/x-www-form-urlencoded' }
    })
    expect(noCsrfRes.statusCode).toBe(403)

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

describe('GET /cases/assign-to-me post-reauthentication redirect', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
  })

  it('redirects back to /cases without 404 after an expired-session POST re-authenticates', async () => {
    const target = makeCaseRecord(1)
    givenCases([target])
    const anonCookie = await app.anonCrumb()

    const unauthPost = await app.post(
      '/cases/assign-to-me',
      `type=direct-producers&page=1&caseIds=${target.id}`,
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
    expect(signinRes.headers.location).toBe('/cases/assign-to-me')
    const signedInCookie = app.nextCookie(signinRes, afterUnauth)

    const assignGetRes = await app.get(
      signinRes.headers.location,
      signedInCookie
    )
    expect(assignGetRes.statusCode).toBe(302)
    expect(assignGetRes.headers.location).toBe('/cases')

    const casesRes = await app.get(
      assignGetRes.headers.location,
      app.nextCookie(assignGetRes, signedInCookie)
    )
    expect(casesRes.statusCode).toBe(200)
  })

  it('preserves lang=cy and forwarded prefix on GET /cases/assign-to-me redirects', async () => {
    const cookie = await app.signIn()

    const welshRes = await app.get('/cases/assign-to-me?lang=cy', cookie)
    expect(welshRes.statusCode).toBe(302)
    expect(welshRes.headers.location).toBe('/cases?lang=cy')

    const prefixedRes = await app.get(
      '/certificates-of-compliance/cases/assign-to-me',
      cookie
    )
    expect(prefixedRes.statusCode).toBe(302)
    expect(prefixedRes.headers.location).toBe(
      '/certificates-of-compliance/cases'
    )
  })

  it('enforces feature flag, valid lang query and mapped regulator nation on GET /cases/assign-to-me', async () => {
    config.set('caseManagement.enabled', false)
    const flagOffRes = await app.get('/cases/assign-to-me')
    expect(flagOffRes.statusCode).toBe(404)
    config.set('caseManagement.enabled', true)

    const badLangRes = await app.get('/cases/assign-to-me?lang=bad!lang')
    expect(badLangRes.statusCode).toBe(400)

    getRegulatorCaseManagementNation.mockReturnValueOnce(null)
    const unmappedRes = await app.get('/cases/assign-to-me')
    expect(unmappedRes.statusCode).toBe(403)
  })
})
