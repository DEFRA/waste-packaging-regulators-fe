import * as cheerio from 'cheerio'
import { http, HttpResponse } from 'msw'

// The rest of the suite signs in through a stub strategy, so it never sees how
// Bell itself fails. These run the app with the real Bell strategy; the
// environment has to be in place before config is first imported.
const B2C = vi.hoisted(() => {
  const b2c = {
    instance: 'https://b2c.example.test',
    domain: 'tenant.onmicrosoft.com',
    userFlow: 'B2C_1A_TEST'
  }
  const env = {
    MOCK_AUTH: 'false',
    AZURE_AD_B2C_CLIENT_ID: 'client-id',
    AZURE_AD_B2C_CLIENT_SECRET: 'client-secret',
    AZURE_AD_B2C_INSTANCE: b2c.instance,
    AZURE_AD_B2C_DOMAIN: b2c.domain,
    AZURE_AD_B2C_USER_FLOW: b2c.userFlow,
    AUTH_COOKIE_SECURE: 'false'
  }
  b2c.previousEnv = Object.fromEntries(
    Object.keys(env).map((key) => [key, process.env[key]])
  )
  Object.assign(process.env, env)
  return b2c
})

// Imported after the env above is set: vi.hoisted runs before these.
import { config } from '#config/config.js'
import { getMockServer } from '#mocks/server.js'
import { createServer } from '#server/server.js'
import { statusCodes } from '#server/common/constants/status-codes.js'
import { mergeCookiesFromResponse } from '#test-helpers/cookies.js'
import {
  applyScenario,
  mockScenario,
  resetScenario
} from '#test-helpers/msw/scenario.js'

const AUTHORITY = `${B2C.instance}/${B2C.domain}/${B2C.userFlow}`
const SIGN_IN_FAILED = 'Sorry, there was a problem signing you in'

function dropCookie(cookieHeader, name) {
  return (cookieHeader ?? '')
    .split('; ')
    .filter((pair) => pair && !pair.startsWith(`${name}=`))
    .join('; ')
}

function getSetCookieHeader(response, name) {
  return (response.headers['set-cookie'] ?? []).find((header) =>
    header.startsWith(`${name}=`)
  )
}

function idTokenFor(claims) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'none' })}.${encode(claims)}.signature`
}

function respondFromTokenEndpoint(resolver) {
  getMockServer().use(http.post(`${AUTHORITY}/oauth2/v2.0/token`, resolver))
}

function issueTokensFor(oid) {
  respondFromTokenEndpoint(() =>
    HttpResponse.json({
      access_token: 'secret-access-token',
      id_token: idTokenFor({ oid, email: 'person@example.com' }),
      token_type: 'Bearer',
      expires_in: 3600
    })
  )
}

function respondWithAccountUser(user) {
  const base = String(config.get('accountApi.baseUrl')).replace(/\/+$/, '')
  getMockServer().use(
    http.get(`${base}/api/users/user-organisations`, () =>
      HttpResponse.json({ user })
    )
  )
}

describe('/signin-oidc with the real Bell strategy', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
    for (const [key, value] of Object.entries(B2C.previousEnv)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
  })

  afterEach(() => {
    resetScenario()
  })

  const get = (url, cookie, headers = {}) =>
    server.inject({
      method: 'GET',
      url,
      headers: { ...headers, ...(cookie ? { cookie } : {}) }
    })

  // Starts sign-in the way a browser does, so a test can come back to the
  // callback holding a genuine state cookie and nonce.
  async function startSignIn(
    initialCookie = '',
    signinPath = '/signin-oidc',
    headers = {}
  ) {
    const response = await get(signinPath, initialCookie, headers)
    const $ = cheerio.load(response.payload)
    const refreshContent = $('meta[http-equiv="refresh"]').attr('content') ?? ''
    const authorizeUrl = refreshContent.replace(/^0;url=/i, '')
    return {
      response,
      cookie: mergeCookiesFromResponse(initialCookie, response),
      authorizeUrl,
      state: authorizeUrl
        ? new URL(authorizeUrl).searchParams.get('state')
        : null
    }
  }

  // A failed callback redirects to the sign-in-failed page, so the code and
  // state leave the address bar; following it shows the page itself.
  async function expectSentToSignInFailed(response) {
    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/sign-in-failed')

    const page = await get(response.headers.location)
    expect(page.statusCode).toBe(statusCodes.ok)
    expect(page.payload).toContain(SIGN_IN_FAILED)
    expect(page.payload).toContain(
      'Try to <a class="govuk-link" href="/signin-oidc">sign in again</a>.'
    )
    expect(page.payload).toContain('eprcustomerservice@defra.gov.uk')
    expect(page.payload).toContain('if you need help')
  }

  it('still sends a new sign-in to B2C', async () => {
    const { response, authorizeUrl, state } = await startSignIn()
    const $ = cheerio.load(response.payload)
    const scriptNonce = $('script').attr('nonce')
    const noscriptHtml = $('noscript').html() ?? ''

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(response.headers.location).toBeUndefined()
    expect(response.headers['content-type']).toBe('text/html; charset=utf-8')
    expect(response.headers['cache-control']).toBe('no-store')
    expect(response.headers['referrer-policy']).toBe('no-referrer')
    expect(response.headers['content-security-policy']).toContain(
      "form-action 'self'"
    )
    expect(scriptNonce).toMatch(/^[a-f0-9]+$/)
    const scriptSrcDirective = response.headers['content-security-policy']
      .split(';')
      .find((directive) => directive.trim().startsWith('script-src '))
    expect(scriptSrcDirective).toContain(`'nonce-${scriptNonce}'`)
    expect($('meta[data-signin-url]').attr('data-signin-url')).toBe(
      authorizeUrl
    )
    expect($('script').text()).toContain('window.location.replace(')
    expect(response.payload).toContain('<noscript>')
    expect(cheerio.load(noscriptHtml)('a').attr('href')).toBe(authorizeUrl)
    expect(noscriptHtml).toContain('Continue</a>')
    expect(getSetCookieHeader(response, 'bell-azure-ad-b2c')).toContain(
      'SameSite=Lax'
    )
    expect(authorizeUrl).toContain(`${AUTHORITY}/oauth2/v2.0/authorize`)
    expect(state).toBeTruthy()
  })

  it('renders the Welsh sign-in bounce page and scopes the Bell state cookie behind the proxy prefix', async () => {
    const { response, authorizeUrl } = await startSignIn(
      '',
      '/signin-oidc?lang=cy',
      { 'x-forwarded-prefix': '/certificates-of-compliance' }
    )
    const $ = cheerio.load(response.payload)
    const bellCookie = getSetCookieHeader(response, 'bell-azure-ad-b2c')

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(response.headers.location).toBeUndefined()
    expect(response.payload).toContain('<html lang="cy">')
    expect(response.payload).toContain('<title>Mewngofnodi</title>')
    expect($('noscript').html()).toContain('Parhau')
    expect(authorizeUrl).toContain(`${AUTHORITY}/oauth2/v2.0/authorize`)
    expect(bellCookie).toContain('Path=/certificates-of-compliance')
    expect(bellCookie).toContain('SameSite=Lax')
  })

  it('signs a regulator in', async () => {
    issueTokensFor('regulator-oid')
    const { cookie, state } = await startSignIn()

    const response = await get(
      `/signin-oidc?code=auth-code&state=${state}`,
      cookie
    )

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/')
  })

  it('handles B2C returning access_denied', async () => {
    const { cookie } = await startSignIn()

    const response = await get(
      '/signin-oidc?error=access_denied&error_description=AADB2C90091%3A+cancelled',
      cookie
    )

    await expectSentToSignInFailed(response)
  })

  it('handles a state that does not match the state cookie', async () => {
    const { cookie } = await startSignIn()

    const response = await get(
      '/signin-oidc?code=auth-code&state=not-the-issued-state',
      cookie
    )

    await expectSentToSignInFailed(response)
  })

  it('lets Bell retry once when the state cookie is missing', async () => {
    const response = await get('/signin-oidc?code=auth-code&state=some-state')

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(response.payload).toContain('http-equiv="refresh"')
  })

  it('handles a state cookie still missing after that retry', async () => {
    const response = await get(
      '/signin-oidc?code=auth-code&state=some-state&refresh=1'
    )

    await expectSentToSignInFailed(response)
  })

  it('handles a failed code-for-token exchange', async () => {
    respondFromTokenEndpoint(() =>
      HttpResponse.json({ error: 'invalid_grant' }, { status: 400 })
    )
    const { cookie, state } = await startSignIn()

    const response = await get(
      `/signin-oidc?code=auth-code&state=${state}`,
      cookie
    )

    await expectSentToSignInFailed(response)
  })

  // OpenID Connect requires the id_token; without it the fault is B2C's or
  // our configuration's, so this is the generic problem page, not a retry.
  it('shows the problem with the service page when B2C returns no id_token', async () => {
    respondFromTokenEndpoint(() =>
      HttpResponse.json({
        access_token: 'secret-access-token',
        token_type: 'Bearer',
        expires_in: 3600
      })
    )
    const { cookie, state } = await startSignIn()

    const response = await get(
      `/signin-oidc?code=auth-code&state=${state}`,
      cookie
    )

    expect(response.statusCode).toBe(statusCodes.internalServerError)
    expect(response.payload).toContain(
      'Sorry, there is a problem with the service'
    )
  })

  it('takes a reloaded callback on to returnTo once signed in', async () => {
    issueTokensFor('regulator-oid')
    const { cookie, state } = await startSignIn()
    const callback = `/signin-oidc?code=auth-code&state=${state}`
    const signedIn = await get(callback, cookie)

    const reload = await get(
      `${callback}&refresh=1`,
      mergeCookiesFromResponse(cookie, signedIn)
    )

    expect(reload.statusCode).toBe(302)
    expect(reload.headers.location).toBe('/')
  })

  it('shows a refused user the 403 with sign out again when they reload it', async () => {
    issueTokensFor('producer-oid')
    respondWithAccountUser({
      firstName: 'Percy',
      lastName: 'Producer',
      serviceRole: 'Basic User',
      serviceRoleId: 3,
      organisations: []
    })
    const { cookie, state } = await startSignIn()
    const callback = `/signin-oidc?code=auth-code&state=${state}`
    const refused = await get(callback, cookie)

    const reload = await get(
      `${callback}&refresh=1`,
      mergeCookiesFromResponse(cookie, refused)
    )

    expect(refused.statusCode).toBe(statusCodes.forbidden)
    expect(reload.statusCode).toBe(statusCodes.forbidden)
    expect(reload.payload).toContain(
      'You do not have permission to access this page'
    )
    expect(reload.payload).toContain('Percy Producer')
    expect(reload.payload).toContain('href="/logout"')
  })

  function setupSearchScenario() {
    const scenario = mockScenario({
      organisations: [
        { name: 'Aldbury Producers Ltd', status: 'pending' },
        { name: 'Braemar Producers Ltd', status: 'pending' }
      ]
    })
    applyScenario(scenario)
    issueTokensFor('regulator-oid')
  }

  it('re-runs search on / after B2C re-authentication even when the session cookie expires mid-login', async () => {
    setupSearchScenario()

    const searchUrl =
      '/?type=direct-producers&tab=pending&sort=DateSubmitted%5Bdesc%5D&search=Aldbury'

    const unauthRes = await get(searchUrl)
    expect(unauthRes.statusCode).toBe(302)
    expect(unauthRes.headers.location).toBe('/signin-oidc')
    expect(getSetCookieHeader(unauthRes, 'auth-return-to')).toBeTruthy()
    const unauthCookies = mergeCookiesFromResponse('', unauthRes)

    const { cookie: preB2cCookies, state } = await startSignIn(unauthCookies)
    const expiredSessionCookies = dropCookie(preB2cCookies, 'session')

    const callbackRes = await get(
      `/signin-oidc?code=auth-code&state=${state}`,
      expiredSessionCookies
    )
    expect(callbackRes.statusCode).toBe(302)
    expect(callbackRes.headers.location).toBe(searchUrl)
    expect(getSetCookieHeader(callbackRes, 'auth-return-to')).toContain(
      'Max-Age=0'
    )

    const signedInCookies = mergeCookiesFromResponse(
      expiredSessionCookies,
      callbackRes
    )
    const searchRes = await get(callbackRes.headers.location, signedInCookies)
    expect(searchRes.statusCode).toBe(statusCodes.ok)
    const $ = cheerio.load(searchRes.payload)
    expect($('input#search').attr('value')).toBe('Aldbury')
    expect($('#search-results').text()).toContain('Aldbury Producers Ltd')
    expect($('#search-results').text()).not.toContain('Braemar Producers Ltd')
  })

  it('preserves search, Welsh locale, and proxy prefix when session expires mid-login', async () => {
    setupSearchScenario()

    const proxyHeaders = { 'x-forwarded-prefix': '/certificates-of-compliance' }
    const searchQuery =
      '?type=direct-producers&tab=pending&sort=DateSubmitted%5Bdesc%5D&search=Aldbury&lang=cy'
    const searchUrl = `/${searchQuery}`

    const unauthRes = await get(searchUrl, '', proxyHeaders)
    expect(unauthRes.statusCode).toBe(302)
    expect(unauthRes.headers.location).toBe(
      '/certificates-of-compliance/signin-oidc?lang=cy'
    )
    expect(getSetCookieHeader(unauthRes, 'auth-return-to')).toContain(
      'Path=/certificates-of-compliance'
    )
    const unauthCookies = mergeCookiesFromResponse('', unauthRes)

    const { cookie: preB2cCookies, state } = await startSignIn(
      unauthCookies,
      '/signin-oidc?lang=cy',
      proxyHeaders
    )
    const expiredSessionCookies = dropCookie(preB2cCookies, 'session')

    const callbackRes = await get(
      `/signin-oidc?code=auth-code&state=${state}`,
      expiredSessionCookies,
      proxyHeaders
    )
    expect(callbackRes.statusCode).toBe(302)
    expect(callbackRes.headers.location).toBe(
      `/certificates-of-compliance${searchQuery}`
    )
    const clearedCookie = getSetCookieHeader(callbackRes, 'auth-return-to')
    expect(clearedCookie).toContain('Max-Age=0')
    expect(clearedCookie).toContain('Path=/certificates-of-compliance')

    const signedInCookies = mergeCookiesFromResponse(
      expiredSessionCookies,
      callbackRes
    )
    const searchRes = await get(searchUrl, signedInCookies, proxyHeaders)
    expect(searchRes.statusCode).toBe(statusCodes.ok)
    const $ = cheerio.load(searchRes.payload)
    expect($('input#search').attr('value')).toBe('Aldbury')
    expect($('#search-results').text()).toContain('Aldbury Producers Ltd')
    expect($('#search-results').text()).not.toContain('Braemar Producers Ltd')
    expect(searchRes.payload).toContain('lang="cy"')
  })

  it('preserves /sign-in-failed?lang=cy via auth-return-to without leaking Welsh onto non-auth routes', async () => {
    const searchUrl = '/?type=direct-producers&search=Aldbury&lang=cy'

    const unauthRes = await get(searchUrl)
    expect(unauthRes.statusCode).toBe(302)
    const unauthCookies = mergeCookiesFromResponse('', unauthRes)

    const { cookie: preB2cCookies } = await startSignIn(
      unauthCookies,
      '/signin-oidc?lang=cy'
    )
    const expiredSessionCookies = dropCookie(preB2cCookies, 'session')

    const cookiesPageRes = await get('/cookies', expiredSessionCookies, {
      'accept-language': 'en-GB'
    })
    expect(cookiesPageRes.statusCode).toBe(statusCodes.ok)
    expect(cookiesPageRes.payload).toContain('lang="en"')

    const failedRes = await get(
      '/signin-oidc?error=access_denied&error_description=AADB2C90091%3A+cancelled',
      expiredSessionCookies,
      { 'accept-language': 'en-GB' }
    )
    expect(failedRes.statusCode).toBe(302)
    expect(failedRes.headers.location).toBe('/sign-in-failed?lang=cy')
    expect(getSetCookieHeader(failedRes, 'auth-return-to')).toBeUndefined()
  })
})
