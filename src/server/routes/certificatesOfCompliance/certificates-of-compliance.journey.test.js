import { load } from 'cheerio'
import { config } from '#config/config.js'
import { statusCodes } from '#server/common/constants/status-codes.js'
import { loadDetailPage } from './detail/detail.page-object.js'
import { loadReport } from './download/report.page-object.js'
import { sessionCookieFromResponse } from '#test-helpers/cookies.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { materialRow, noDataRow } from '#test-helpers/msw/obligations.js'

// Obligation data the material-table tests assert against, declared here so the
// per-material tonnages and statuses are visible next to the assertions.
const ALL_MATERIALS = [
  'Aluminium',
  'Paper',
  'Plastic',
  'Steel',
  'Wood',
  'GlassRemelt',
  'Glass'
]
const allMetObligations = ALL_MATERIALS.map((material) =>
  materialRow(material, 100, 100)
)
const allNoDataObligations = ALL_MATERIALS.map((material) =>
  noDataRow(material, 100)
)
const mixedObligations = [
  materialRow('Aluminium', 215, 215, 'Met'),
  materialRow('Paper', 870, 870, 'Met'),
  materialRow('Plastic', 1740, 1500, 'NotMet'),
  materialRow('Steel', 365, 365, 'Met'),
  noDataRow('Wood', 80),
  materialRow('GlassRemelt', 420, 380, 'NotMet'),
  noDataRow('Glass', 220)
]

describe('certificates of compliance — journey', () => {
  const app = setupRegulatorsApp()
  // A crumb minted without signing in, mirroring a real browser that loaded a
  // form (and its crumb) before its session lapsed.
  let anonCrumbCookie

  beforeAll(async () => {
    anonCrumbCookie = await app.anonCrumb()
  })

  // POST a form body with the crumb echoed back from the given cookie.
  const postForm = (url, cookie, payload = '') => app.post(url, payload, cookie)

  // Drive the two-step cancel flow: choose a reason, then confirm and send. The
  // reason travels in the form body, not the session.
  const cancelDeclaration = async (detailPath, cookie) => {
    await postForm(
      `${detailPath}/cancel/reason`,
      cookie,
      'cancel-reason=producer-request'
    )
    return postForm(
      `${detailPath}/cancel`,
      cookie,
      'cancel-reason=producer-request'
    )
  }

  describe('unauthenticated access', () => {
    let detailPath

    beforeEach(() => {
      detailPath = app
        .given([{ name: 'Halvern Producers Ltd', status: 'pending' }])
        .byName('Halvern Producers Ltd').detailPath
    })

    it('redirects the list page to /signin-oidc and stores returnTo', async () => {
      const listUrl =
        '/certificates-of-compliance?type=direct-producers&tab=pending'
      const response = await app.server.inject({ method: 'GET', url: listUrl })

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        '/certificates-of-compliance/signin-oidc'
      )
    })

    it('redirects the detail page to /signin-oidc and stores returnTo', async () => {
      const response = await app.get(detailPath, null)

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        '/certificates-of-compliance/signin-oidc'
      )
    })

    it('redirects back to the originally requested page after sign in', async () => {
      const listUrl =
        '/certificates-of-compliance?type=direct-producers&tab=pending'

      const unauthResponse = await app.server.inject({
        method: 'GET',
        url: listUrl
      })
      expect(unauthResponse.statusCode).toBe(302)
      const unauthCookie = sessionCookieFromResponse(unauthResponse)

      const signinResponse = await app.server.inject({
        method: 'GET',
        url: '/signin-oidc',
        headers: { cookie: unauthCookie }
      })
      expect(signinResponse.statusCode, 'Should respond with accepted').toBe(
        302
      )

      expect(
        signinResponse.headers.location,
        'Should redirect to the requested URL'
      ).toBe(listUrl)
    })
  })

  describe('list → detail navigation', () => {
    let scenario

    beforeEach(() => {
      scenario = app.given([
        { name: 'Aldbury Producers Ltd', status: 'pending' },
        { name: 'Braemar Producers Ltd', status: 'pending' },
        { name: 'Cedar Producers Ltd', status: 'accepted' },
        { name: 'Dover Producers Ltd', status: 'not-submitted' },
        {
          name: 'Elgin Compliance Operators',
          type: 'compliance-scheme',
          status: 'not-submitted'
        }
      ])
    })

    it('list page renders items with links to detail pages', async () => {
      const response = await app.get(
        '/certificates-of-compliance?type=direct-producers&tab=pending'
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      for (const item of scenario.rowsFor('DirectProducer', 'pending')) {
        expect(response.payload).toContain(item.organisationName)
        expect(response.payload).toContain(
          `/certificates-of-compliance/${item.organisationId}/certificate/${item.id}`
        )
      }
    })

    it('not-submitted list shows organisation name with a detail link including obligation year', async () => {
      const response = await app.get(
        '/certificates-of-compliance?type=direct-producers&tab=not-submitted'
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      for (const item of scenario.rowsFor('DirectProducer', 'not-submitted')) {
        expect(response.payload).toContain(item.organisationName)
        expect(response.payload).toContain(
          `/certificates-of-compliance/${item.organisationId}?obligationYear=2026`
        )
        expect(response.payload).not.toContain(
          `/certificates-of-compliance/${item.organisationId}/null`
        )
      }
    })

    it('compliance scheme not-submitted list shows the organisation ID (reference number)', async () => {
      const response = await app.get(
        '/certificates-of-compliance?type=compliance-schemes&tab=not-submitted'
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      for (const item of scenario.rowsFor(
        'ComplianceScheme',
        'not-submitted'
      )) {
        expect(response.payload).toContain(item.organisationReferenceNumber)
        expect(response.payload).toContain(item.organisationName)
      }
    })

    it('following a pending item link loads the detail page', async () => {
      const org = scenario.byName('Aldbury Producers Ltd')
      const listResponse = await app.get(
        '/certificates-of-compliance?type=direct-producers&tab=pending'
      )
      expect(listResponse.statusCode, 'Should return list page').toBe(
        statusCodes.ok
      )

      const match = listResponse.payload.match(
        new RegExp(
          `href="(\\/certificates-of-compliance\\/[^"]+\\/${org.declarationId}[^"]*)"`
        )
      )
      expect(match, 'Should extract detail link').not.toBeNull()

      const detailPath = match[1]
      const detailResponse = await app.get(detailPath)

      expect(
        detailResponse.statusCode,
        'Should successfully call detail page'
      ).toBe(statusCodes.ok)
      const { heading } = loadDetailPage(detailResponse.payload)
      expect(heading, 'Should show organisation name on detail page').toContain(
        org.name
      )
    })

    it('following an accepted item link loads the detail page', async () => {
      const org = scenario.byName('Cedar Producers Ltd')
      const listResponse = await app.get(
        '/certificates-of-compliance?type=direct-producers&tab=accepted'
      )
      expect(listResponse.statusCode, 'Should return list page').toBe(
        statusCodes.ok
      )
      expect(
        listResponse.payload,
        'Should return list page with organisation name'
      ).toContain(org.name)

      const match = listResponse.payload.match(
        new RegExp(
          `href="(\\/certificates-of-compliance\\/[^"]+\\/${org.declarationId}[^"]*)"`
        )
      )
      expect(match).not.toBeNull()

      const detailPath = match[1]
      const detailResponse = await app.get(detailPath)

      expect(
        detailResponse.statusCode,
        'Should successfully call detail page'
      ).toBe(statusCodes.ok)
      const { heading } = loadDetailPage(detailResponse.payload)
      expect(heading, 'Should show organisation name on detail page').toContain(
        org.name
      )
    })
  })

  describe('detail page actions', () => {
    let scenario

    beforeEach(() => {
      scenario = app.given([
        { name: 'Pending Producers Ltd', status: 'pending' },
        {
          name: 'Pending Compliance Operators',
          type: 'compliance-scheme',
          status: 'pending'
        },
        { name: 'Accepted Producers Ltd', status: 'accepted' },
        {
          name: 'Accepted Compliance Operators',
          type: 'compliance-scheme',
          status: 'accepted'
        },
        {
          name: 'Cancelled Producers Ltd',
          status: 'cancelled',
          listed: false
        },
        {
          name: 'Cancelled Compliance Operators',
          type: 'compliance-scheme',
          status: 'cancelled',
          listed: false
        }
      ])
    })

    it('shows Accept and Cancel certificate buttons for a pending direct producer', async () => {
      const org = scenario.byName('Pending Producers Ltd')
      const response = await app.get(org.detailPath)

      expect(response.statusCode).toBe(statusCodes.ok)
      const { actions } = loadDetailPage(response.payload)
      expect(actions.accept.text).toBe('Accept certificate')
      expect(actions.cancel.text).toBe('Cancel certificate')
    })

    it('shows Accept and Cancel statement buttons for a pending compliance scheme', async () => {
      const org = scenario.byName('Pending Compliance Operators')
      const response = await app.get(org.detailPath)

      expect(response.statusCode).toBe(statusCodes.ok)
      const { actions } = loadDetailPage(response.payload)
      expect(actions.accept.text).toBe('Accept statement')
      expect(actions.cancel.text).toBe('Cancel statement')
    })

    it('shows cancel only for an accepted direct producer', async () => {
      const org = scenario.byName('Accepted Producers Ltd')
      const response = await app.get(org.detailPath)

      expect(response.statusCode).toBe(statusCodes.ok)
      const { actions } = loadDetailPage(response.payload)
      expect(actions.accept).toBeNull()
      expect(actions.cancel.text).toBe('Cancel certificate')
      expect(actions.cancel.href).toBe(`${org.detailPath}/cancel/reason`)
    })

    it('shows cancel only for an accepted compliance scheme', async () => {
      const org = scenario.byName('Accepted Compliance Operators')
      const response = await app.get(org.detailPath)

      expect(response.statusCode).toBe(statusCodes.ok)
      const { actions } = loadDetailPage(response.payload)
      expect(actions.accept).toBeNull()
      expect(actions.cancel.text).toBe('Cancel statement')
      expect(actions.cancel.href).toBe(`${org.detailPath}/cancel/reason`)
    })

    it('shows no action buttons for a cancelled direct producer', async () => {
      const org = scenario.byName('Cancelled Producers Ltd')
      const response = await app.get(org.detailPath)

      expect(response.statusCode).toBe(statusCodes.ok)
      const { actions } = loadDetailPage(response.payload)
      expect(actions.accept).toBeNull()
      expect(actions.cancel).toBeNull()
    })

    it('shows no action buttons for a cancelled compliance scheme', async () => {
      const org = scenario.byName('Cancelled Compliance Operators')
      const response = await app.get(org.detailPath)

      expect(response.statusCode).toBe(statusCodes.ok)
      const { actions } = loadDetailPage(response.payload)
      expect(actions.accept).toBeNull()
      expect(actions.cancel).toBeNull()
    })

    it('cancel flow redirects to detail with cancelled banner styling', async () => {
      const org = scenario.byName('Pending Producers Ltd')
      const cancelResponse = await cancelDeclaration(
        org.detailPath,
        app.authCookie
      )

      expect(cancelResponse.statusCode).toBe(302)
      expect(cancelResponse.headers.location).toBe(org.detailPath)

      const detailResponse = await app.get(
        org.detailPath,
        app.nextCookie(cancelResponse, app.authCookie)
      )

      const detailsPage = loadDetailPage(detailResponse.payload)
      expect(detailsPage.banner.present).toBe(true)
      expect(detailsPage.banner.cancelled).toBe(true)
      expect(detailsPage.banner.heading).toBe('Certificate cancelled')
    })

    it('compliance scheme cancel flow shows statement cancelled banner', async () => {
      const org = scenario.byName('Pending Compliance Operators')
      const cancelResponse = await cancelDeclaration(
        org.detailPath,
        app.authCookie
      )

      expect(cancelResponse.statusCode).toBe(302)

      const detailResponse = await app.get(
        org.detailPath,
        app.nextCookie(cancelResponse, app.authCookie)
      )

      const detailsPage = loadDetailPage(detailResponse.payload)
      expect(detailsPage.banner.present).toBe(true)
      expect(detailsPage.banner.cancelled).toBe(true)
      expect(detailsPage.banner.heading).toBe('Statement cancelled')
      expect(detailsPage.banner.text).toBe(
        'Statement has been cancelled and an email sent to the compliance scheme.'
      )
    })
  })

  describe('sign-in populates user in session for certificate actions', () => {
    let org

    beforeEach(() => {
      org = app
        .given([{ name: 'Signin Producers Ltd', status: 'pending' }])
        .byName('Signin Producers Ltd')
    })

    it('cancel action redirects to /signin-oidc when no user is in session', async () => {
      const response = await postForm(
        `${org.detailPath}/cancel`,
        anonCrumbCookie
      )

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        '/certificates-of-compliance/signin-oidc'
      )
    })

    it('cancel action succeeds after sign-in populates user from account API', async () => {
      const cookie = await app.signIn()

      const cancelResponse = await cancelDeclaration(org.detailPath, cookie)

      expect(cancelResponse.statusCode).toBe(302)
      expect(cancelResponse.headers.location).toBe(org.detailPath)
    })

    it('full flow: unauthenticated action → sign-in with user from account API → action succeeds', async () => {
      const acceptUrl = `${org.detailPath}/accept`

      // Submit the confirmation unauthenticated (carrying a crumb, as a real
      // form would) — stored as returnTo and redirected to sign-in
      const unauthResponse = await postForm(
        acceptUrl,
        anonCrumbCookie,
        'confirm-accept=yes'
      )
      expect(unauthResponse.statusCode).toBe(302)
      expect(unauthResponse.headers.location).toBe(
        '/certificates-of-compliance/signin-oidc'
      )
      const afterUnauth = app.nextCookie(unauthResponse, anonCrumbCookie)

      // Sign in — account API populates user in session, redirects back to acceptUrl
      const signinResponse = await app.server.inject({
        method: 'GET',
        url: '/signin-oidc',
        headers: { cookie: afterUnauth }
      })
      expect(signinResponse.statusCode).toBe(302)
      expect(signinResponse.headers.location).toBe(acceptUrl)
      const signedInCookie = app.nextCookie(signinResponse, afterUnauth)

      // Retry with the signed-in session — approval succeeds
      const acceptResponse = await postForm(
        acceptUrl,
        signedInCookie,
        'confirm-accept=yes'
      )
      expect(acceptResponse.statusCode).toBe(302)
      expect(acceptResponse.headers.location).toBe(org.detailPath)
    })
  })

  describe('accept confirmation journey', () => {
    let producer
    let scheme

    beforeEach(() => {
      const scenario = app.given([
        { name: 'Confirm Producers Ltd', status: 'pending' },
        {
          name: 'Confirm Compliance Operators',
          type: 'compliance-scheme',
          status: 'pending'
        }
      ])
      producer = scenario.byName('Confirm Producers Ltd')
      scheme = scenario.byName('Confirm Compliance Operators')
    })

    const postAccept = (detailPath, choice, cookie) =>
      postForm(`${detailPath}/accept`, cookie, `confirm-accept=${choice}`)

    it('detail page Accept button links to the confirmation page', async () => {
      const response = await app.get(producer.detailPath)

      expect(response.statusCode).toBe(statusCodes.ok)
      const { actions } = loadDetailPage(response.payload)
      expect(actions.accept.href).toBe(`${producer.detailPath}/accept`)
    })

    it('GET on the confirmation page renders the Yes/No form', async () => {
      const response = await app.get(`${producer.detailPath}/accept`)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain(producer.name)
      expect(response.payload).toContain('confirm-accept')
    })

    it('"yes" runs the approve action and lands on detail with the accepted banner', async () => {
      const yesResponse = await postAccept(
        producer.detailPath,
        'yes',
        app.authCookie
      )
      expect(yesResponse.statusCode).toBe(302)
      expect(yesResponse.headers.location).toBe(producer.detailPath)

      const detailResponse = await app.get(
        producer.detailPath,
        app.nextCookie(yesResponse, app.authCookie)
      )
      const detailsPage = loadDetailPage(detailResponse.payload)
      expect(detailsPage.banner.present).toBe(true)
      expect(detailsPage.banner.cancelled).toBe(false)
      expect(detailsPage.banner.success).toBe(true)
      expect(detailsPage.banner.heading).toBe('Certificate accepted')
      expect(detailsPage.banner.text).toBe('Certificate has been accepted.')
    })

    it('"no" returns to detail without invoking the approve action', async () => {
      const noResponse = await postAccept(
        producer.detailPath,
        'no',
        app.authCookie
      )
      expect(noResponse.statusCode).toBe(302)
      expect(noResponse.headers.location).toBe(producer.detailPath)

      const detailResponse = await app.get(
        producer.detailPath,
        app.nextCookie(noResponse, app.authCookie)
      )
      expect(detailResponse.statusCode).toBe(statusCodes.ok)
      const { banner } = loadDetailPage(detailResponse.payload)
      expect(banner.present).toBe(false)
    })

    it('submitting without a choice re-renders the form with an error summary', async () => {
      const response = await postAccept(producer.detailPath, '', app.authCookie)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('There is a problem')
      expect(response.payload).toContain('Select yes or no')
    })

    it('"yes" on a Compliance Scheme shows statement-accepted banner', async () => {
      const yesResponse = await postAccept(
        scheme.detailPath,
        'yes',
        app.authCookie
      )
      expect(yesResponse.statusCode).toBe(302)

      const detailResponse = await app.get(
        scheme.detailPath,
        app.nextCookie(yesResponse, app.authCookie)
      )
      const detailsPage = loadDetailPage(detailResponse.payload)
      expect(detailsPage.banner.present).toBe(true)
      expect(detailsPage.banner.heading).toBe('Statement accepted')
      expect(detailsPage.banner.text).toBe('Statement has been accepted.')
    })
  })

  describe('declaration section', () => {
    let scenario

    beforeEach(() => {
      scenario = app.given([
        { name: 'Pending Producers Ltd', status: 'pending' },
        {
          name: 'Pending Compliance Operators',
          type: 'compliance-scheme',
          status: 'pending'
        },
        { name: 'Accepted Producers Ltd', status: 'accepted' },
        { name: 'Unsubmitted Producers Ltd', status: 'not-submitted' },
        {
          name: 'Cancelled Producers Ltd',
          status: 'cancelled',
          listed: false,
          cancelledBy: 'James Walker',
          cancelledDate: '2026-03-10T09:15:00Z',
          cancelledReason: 'Submitted after the deadline.'
        },
        {
          name: 'Cancelled Compliance Operators',
          type: 'compliance-scheme',
          status: 'cancelled',
          listed: false,
          cancelledBy: 'James Walker',
          cancelledDate: '2026-03-08T11:30:00Z',
          cancelledReason: 'Incomplete member data submitted.'
        }
      ])
    })

    it('shows the declaration for a submitted (pending) direct producer', async () => {
      const org = scenario.byName('Pending Producers Ltd')
      const { declaration } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(declaration.present).toBe(true)
      expect(declaration.documentNoun).toBe('certificate of compliance')
    })

    it('shows the declaration for a submitted (pending) compliance scheme with statement wording', async () => {
      const org = scenario.byName('Pending Compliance Operators')
      const { declaration } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(declaration.present).toBe(true)
      expect(declaration.documentNoun).toBe('statement of compliance')
    })

    it('shows the declaration for an accepted direct producer', async () => {
      const org = scenario.byName('Accepted Producers Ltd')
      const { declaration } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(declaration.present).toBe(true)
    })

    it('hides the declaration for an unsubmitted organisation', async () => {
      const org = scenario.byName('Unsubmitted Producers Ltd')
      const { declaration } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(declaration.present).toBe(false)
    })

    it('shows the declaration for a cancelled direct producer', async () => {
      const org = scenario.byName('Cancelled Producers Ltd')
      const detailsPage = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(detailsPage.declaration.present).toBe(true)
      expect(detailsPage.declaration.documentNoun).toBe(
        'certificate of compliance'
      )
      expect(detailsPage.cancellation.present).toBe(true)
      expect(detailsPage.cancellation.statusLabel).toBe('Submission status')
      expect(detailsPage.cancellation.statusTag).toEqual({
        text: 'Cancelled',
        colour: 'yellow'
      })
      expect(detailsPage.cancellation.cancelledBy).toBe('James Walker')
      expect(detailsPage.cancellation.cancelledDate).toBe(
        '10 March 2026 at 09:15'
      )
      expect(detailsPage.cancellation.reason).toBe(
        'Submitted after the deadline.'
      )
    })

    it('shows the declaration for a cancelled compliance scheme', async () => {
      const org = scenario.byName('Cancelled Compliance Operators')
      const detailsPage = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(detailsPage.declaration.present).toBe(true)
      expect(detailsPage.declaration.documentNoun).toBe(
        'statement of compliance'
      )
      expect(detailsPage.cancellation.present).toBe(true)
      expect(detailsPage.cancellation.statusLabel).toBe('Submission status')
      expect(detailsPage.cancellation.statusTag).toEqual({
        text: 'Cancelled',
        colour: 'yellow'
      })
      expect(detailsPage.cancellation.cancelledBy).toBe('James Walker')
      expect(detailsPage.cancellation.cancelledDate).toBe(
        '8 March 2026 at 11:30'
      )
      expect(detailsPage.cancellation.reason).toBe(
        'Incomplete member data submitted.'
      )
    })
  })

  describe('inset text', () => {
    let scenario

    beforeEach(() => {
      scenario = app.given([
        { name: 'Pending Producers Ltd', status: 'pending' },
        {
          name: 'Pending Compliance Operators',
          type: 'compliance-scheme',
          status: 'pending'
        },
        { name: 'Unsubmitted Producers Ltd', status: 'not-submitted' },
        {
          name: 'Unsubmitted Compliance Operators',
          type: 'compliance-scheme',
          status: 'not-submitted'
        }
      ])
    })

    it('shows the submission message for a submitted direct producer', async () => {
      const org = scenario.byName('Pending Producers Ltd')
      const { insetText } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(insetText).toContain(
        'The information on this certificate was correct at the time of submission.'
      )
    })

    it('shows the submission message for a submitted compliance scheme', async () => {
      const org = scenario.byName('Pending Compliance Operators')
      const { insetText } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(insetText).toContain(
        'The information on this statement was correct at the time of submission.'
      )
    })

    it('shows the not-submitted certificate message for an unsubmitted direct producer', async () => {
      const org = scenario.byName('Unsubmitted Producers Ltd')
      const { insetText } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(insetText).toContain(
        'This certificate is not submitted so the information will update if changed by the producer.'
      )
    })

    it('shows the not-submitted statement message for an unsubmitted compliance scheme', async () => {
      const org = scenario.byName('Unsubmitted Compliance Operators')
      const { insetText } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(insetText).toContain(
        'This statement is not submitted so the information will update if changed by the compliance scheme.'
      )
    })
  })

  describe('not-submitted compliance scheme detail', () => {
    let scenario

    beforeEach(() => {
      scenario = app.given([
        {
          // The heading shows the trading name, not the scheme registered name,
          // and the nominated contact is the Approved Person, not the Basic User.
          name: 'FuturePack Operators',
          schemeName: 'FuturePack Compliance Scheme',
          type: 'compliance-scheme',
          status: 'not-submitted',
          persons: [
            {
              firstName: 'Sam',
              lastName: 'Reed',
              email: 'sam.reed@example.test',
              telephoneNumber: '020 7946 1111',
              serviceRole: 'Basic User'
            },
            {
              firstName: 'Nadia',
              lastName: 'Clarke',
              email: 'nadia.clarke@futurepack.test',
              telephoneNumber: '020 7946 0103',
              serviceRole: 'Approved Person'
            }
          ]
        },
        {
          name: 'Southgate Operators',
          type: 'compliance-scheme',
          status: 'not-submitted'
        }
      ])
    })

    it('headings show the trading name, not the scheme registered name', async () => {
      const org = scenario.byName('FuturePack Operators')
      const payload = (await app.get(org.detailPath)).payload
      const { heading } = loadDetailPage(payload)

      expect(heading).toBe('FuturePack Operators')
    })

    it('not-submitted list shows the trading name, not the scheme registered name', async () => {
      const response = await app.get(
        '/certificates-of-compliance?type=compliance-schemes&tab=not-submitted'
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('FuturePack Operators')
      expect(response.payload).not.toContain('FuturePack Compliance Scheme')
    })

    it('list row and detail heading show the same name', async () => {
      const org = scenario.byName('FuturePack Operators')
      const { heading } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(heading).toBe(org.expectedRow.organisationName)
    })

    it('shows the email address and phone number of the nominated contact', async () => {
      const org = scenario.byName('FuturePack Operators')
      const payload = (await app.get(org.detailPath)).payload
      const { summaryRows } = loadDetailPage(payload)

      expect(summaryRows.emailAddress.value).toBe(
        'nadia.clarke@futurepack.test'
      )
      expect(summaryRows.phoneNumber.value).toBe('020 7946 0103')
      expect(payload).not.toContain('sam.reed@example.test')
    })

    it('populates organisation type and company number for every scheme', async () => {
      for (const item of scenario.rowsFor(
        'ComplianceScheme',
        'not-submitted'
      )) {
        const { heading, summaryRows } = loadDetailPage(
          (
            await app.get(
              `/certificates-of-compliance/${item.organisationId}?obligationYear=2026`
            )
          ).payload
        )

        expect(heading).toBe(item.organisationName)
        expect(summaryRows.organisationType.value).toBe('Compliance scheme')
        expect(summaryRows.companyNumber.value).not.toContain('No data')
      }
    })

    it('keeps Name on account hidden — there is no submitter', async () => {
      const org = scenario.byName('FuturePack Operators')
      const { summaryRows } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(summaryRows.nameOnAccount.present).toBe(false)
    })
  })

  describe('Regulation 43 section', () => {
    let scenario

    beforeEach(() => {
      scenario = app.given([
        {
          name: 'EcoPack Group',
          type: 'compliance-scheme',
          status: 'pending',
          regulation43: false
        },
        {
          name: 'Nationwide Packaging Group',
          type: 'compliance-scheme',
          status: 'accepted',
          regulation43: true
        },
        {
          name: 'Unsubmitted Compliance Operators',
          type: 'compliance-scheme',
          status: 'not-submitted'
        },
        { name: 'Producer Ltd', status: 'pending' }
      ])
    })

    it('shows the not complied statement for a not compliant compliance scheme', async () => {
      const org = scenario.byName('EcoPack Group')
      const { regulation43 } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(regulation43.present).toBe(true)
      expect(regulation43.text).toBe(
        'EcoPack Group declared they have not complied with all other requirements in regulation 43.'
      )
    })

    it('shows the complied statement for a compliant compliance scheme', async () => {
      const org = scenario.byName('Nationwide Packaging Group')
      const { regulation43 } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(regulation43.present).toBe(true)
      expect(regulation43.text).toBe(
        'Nationwide Packaging Group declared they have complied with all other requirements in regulation 43.'
      )
    })

    it('shows a grey No data empty state for a compliance scheme with no submission', async () => {
      const org = scenario.byName('Unsubmitted Compliance Operators')
      const { regulation43 } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(regulation43.present).toBe(true)
      expect(regulation43.text).toBe('No data')
    })

    it('does not show the section for a direct producer', async () => {
      const org = scenario.byName('Producer Ltd')
      const { regulation43 } = loadDetailPage(
        (await app.get(org.detailPath)).payload
      )

      expect(regulation43.present).toBe(false)
    })
  })

  describe('obligation tables render', () => {
    const met = { text: 'Met', colour: 'green' }
    const notMet = { text: 'Not met', colour: 'red' }
    const noData = { text: 'No data', colour: 'grey' }

    describe('fully-Met direct producer detail', () => {
      let org
      beforeEach(() => {
        org = app
          .given([
            {
              name: 'Fullymet Producers Ltd',
              status: 'pending',
              obligations: allMetObligations
            }
          ])
          .byName('Fullymet Producers Ltd')
      })

      it('renders green Met tags on every material row and the totals row', async () => {
        const { materials } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )

        for (const row of materials.rows) {
          expect(row.statusTag).toEqual(met)
        }
        expect(materials.totals.statusTag).toEqual(met)
      })

      it('renders green Met tags on every glass row and the totals row', async () => {
        const { glass } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )

        for (const row of glass.rows) {
          expect(row.statusTag).toEqual(met)
        }
        expect(glass.totals.statusTag).toEqual(met)
      })
    })

    describe('mixed direct producer detail', () => {
      let org
      beforeEach(() => {
        org = app
          .given([
            {
              name: 'Mixed Producers Ltd',
              status: 'pending',
              obligations: mixedObligations
            }
          ])
          .byName('Mixed Producers Ltd')
      })

      it('renders the correct 3-state tag per material row', async () => {
        const { materials } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )
        const byName = Object.fromEntries(
          materials.rows.map((r) => [r.material, r.statusTag])
        )

        expect(byName.Aluminium).toEqual(met)
        expect(byName.Glass).toEqual(notMet)
        expect(byName.Plastic).toEqual(notMet)
        expect(byName.Wood).toEqual(noData)
      })

      it('renders 0 in the tonnage cells of the null-tonnage Wood row', async () => {
        const { materials } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )
        const wood = materials.rows.find((r) => r.material === 'Wood')

        expect(wood.tonnages).toEqual({
          obligationToMeet: '80',
          awaitingAcceptance: '0',
          accepted: '0',
          outstanding: '0'
        })
      })

      it('renders a red Not met tag on the materials totals row', async () => {
        const { materials } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )

        expect(materials.totals.statusTag).toEqual(notMet)
      })

      it('renders Glass tonnages in the materials table equal to the glass breakdown totals', async () => {
        const { materials, glass } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )
        const glassRow = materials.rows.find((r) => r.material === 'Glass')

        expect(glassRow.tonnages).toEqual(glass.totals.tonnages)
      })

      it('renders the correct 3-state tag per glass row', async () => {
        const { glass } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )
        const byName = Object.fromEntries(
          glass.rows.map((r) => [r.material, r.statusTag])
        )

        expect(byName['Glass remelt']).toEqual(notMet)
        expect(byName['Remaining glass']).toEqual(noData)
      })

      it('renders 0 in the tonnage cells of the null-tonnage Remaining glass row', async () => {
        const { glass } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )
        const remainingGlass = glass.rows.find(
          (r) => r.material === 'Remaining glass'
        )

        expect(remainingGlass.tonnages).toEqual({
          obligationToMeet: '220',
          awaitingAcceptance: '0',
          accepted: '0',
          outstanding: '0'
        })
      })
    })

    describe('fully-Met compliance scheme detail', () => {
      let org
      beforeEach(() => {
        org = app
          .given([
            {
              name: 'Fullymet Compliance Operators',
              type: 'compliance-scheme',
              status: 'pending',
              obligations: allMetObligations
            }
          ])
          .byName('Fullymet Compliance Operators')
      })

      it('renders green Met tags on every material and glass row and both totals rows', async () => {
        const { materials, glass } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )

        for (const row of [...materials.rows, ...glass.rows]) {
          expect(row.statusTag).toEqual(met)
        }
        expect(materials.totals.statusTag).toEqual(met)
        expect(glass.totals.statusTag).toEqual(met)
      })
    })

    describe('mixed compliance scheme detail', () => {
      let org
      beforeEach(() => {
        org = app
          .given([
            {
              name: 'Mixed Compliance Operators',
              type: 'compliance-scheme',
              status: 'accepted',
              obligations: mixedObligations
            }
          ])
          .byName('Mixed Compliance Operators')
      })

      it('renders the correct 3-state tag per material row', async () => {
        const { materials } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )
        const byName = Object.fromEntries(
          materials.rows.map((r) => [r.material, r.statusTag])
        )

        expect(byName.Aluminium).toEqual(met)
        expect(byName.Glass).toEqual(notMet)
        expect(byName.Wood).toEqual(noData)
      })

      it('renders a red Not met tag on the materials totals row', async () => {
        const { materials } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )

        expect(materials.totals.statusTag).toEqual(notMet)
      })
    })

    describe('not-submitted direct producer detail', () => {
      let org
      beforeEach(() => {
        org = app
          .given([
            {
              name: 'Nodata Producers Ltd',
              status: 'not-submitted',
              obligations: allNoDataObligations
            }
          ])
          .byName('Nodata Producers Ltd')
      })

      it('renders a grey No data tag on every material and glass row and both totals rows', async () => {
        const { materials, glass } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )

        for (const row of [...materials.rows, ...glass.rows]) {
          expect(row.statusTag).toEqual(noData)
        }
        expect(materials.totals.statusTag).toEqual(noData)
        expect(glass.totals.statusTag).toEqual(noData)
      })

      it('hides submission-only summary rows and shows live recycling status', async () => {
        const { summaryRows } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )

        expect(summaryRows.submissionStatus.present).toBe(true)
        expect(summaryRows.submissionStatus.tag).toEqual({
          text: 'Not submitted',
          colour: 'grey'
        })
        expect(summaryRows.submittedOn.present).toBe(false)
        expect(summaryRows.nameOnAccount.present).toBe(false)

        // All materials are NoDataYet, so the summary row reads "No data"
        expect(summaryRows.recyclingObligations.present).toBe(true)
        expect(summaryRows.recyclingObligations.value).toBe('No data')
        expect(summaryRows.recyclingObligations.tag).toBe(null)
      })
    })

    describe('not-submitted compliance scheme detail', () => {
      let org
      beforeEach(() => {
        org = app
          .given([
            {
              name: 'Nodata Compliance Operators',
              type: 'compliance-scheme',
              status: 'not-submitted',
              obligations: allNoDataObligations
            }
          ])
          .byName('Nodata Compliance Operators')
      })

      it('hides submission-only summary rows', async () => {
        const { summaryRows } = loadDetailPage(
          (await app.get(org.detailPath)).payload
        )

        expect(summaryRows.submittedOn.present).toBe(false)
        expect(summaryRows.nameOnAccount.present).toBe(false)
        expect(summaryRows.submissionStatus.tag).toEqual({
          text: 'Not submitted',
          colour: 'grey'
        })
      })
    })

    describe('showObligations', () => {
      let withObligations
      let nullObligations
      let emptyObligations
      beforeEach(() => {
        const scenario = app.given([
          {
            name: 'Has Obligations Ltd',
            status: 'not-submitted',
            obligations: allNoDataObligations
          },
          {
            name: 'Null Obligations Ltd',
            status: 'not-submitted',
            obligations: null
          },
          {
            name: 'Empty Obligations Ltd',
            status: 'not-submitted',
            obligations: []
          }
        ])
        withObligations = scenario.byName('Has Obligations Ltd')
        nullObligations = scenario.byName('Null Obligations Ltd')
        emptyObligations = scenario.byName('Empty Obligations Ltd')
      })

      it('shows the obligations table when the org has obligations', async () => {
        const { obligations } = loadDetailPage(
          (await app.get(withObligations.detailPath)).payload
        )

        expect(obligations.tablePresent).toBe(true)
      })

      it('hides the obligations table and shows No data when obligations is null', async () => {
        const response = await app.get(nullObligations.detailPath)

        expect(response.statusCode).toBe(statusCodes.ok)
        const { obligations } = loadDetailPage(response.payload)
        expect(obligations.tablePresent).toBe(false)
        expect(obligations.noData).toBe(true)
      })

      it('hides the obligations table and shows No data when obligations is an empty array', async () => {
        const response = await app.get(emptyObligations.detailPath)

        expect(response.statusCode).toBe(statusCodes.ok)
        const { obligations } = loadDetailPage(response.payload)
        expect(obligations.tablePresent).toBe(false)
        expect(obligations.noData).toBe(true)
      })
    })
  })

  // Search spans both backends: the declaration search for what has been
  // submitted, and the unsubmitted endpoint for what has not. These drive the
  // whole stack so the links the merged rows build are actually followed.
  describe('search across submitted and not-submitted organisations', () => {
    let scenario

    beforeEach(() => {
      scenario = app.given([
        {
          name: 'Halton Producers Ltd',
          organisationId: 'org-halton',
          reference: '100301',
          status: 'pending',
          dateSubmitted: '2027-03-05'
        },
        {
          name: 'Halton Holdings Ltd',
          organisationId: 'org-halton-holdings',
          reference: '100302',
          status: 'not-submitted'
        },
        {
          name: 'Halton Cancelled Ltd',
          organisationId: 'org-halton-cancelled',
          reference: '100303',
          status: 'cancelled',
          dateSubmitted: '2027-02-01'
        }
      ])
    })

    const search = (term, type = 'direct-producers') =>
      app.get(
        `/certificates-of-compliance?type=${type}&search=${encodeURIComponent(term)}`
      )

    it('one term returns submitted and never-submitted organisations together', async () => {
      const response = await search('Halton')

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain('Halton Producers Ltd')
      expect(response.payload).toContain('Halton Holdings Ltd')
      expect(response.payload).toContain('Halton Cancelled Ltd')
      // Pending, plus a Not submitted row for each organisation without a live
      // submission, plus the cancelled declaration itself.
      expect(response.payload).toContain('4 results for')
    })

    it('a Not submitted search row leads to the organisation detail page', async () => {
      const org = scenario.byName('Halton Holdings Ltd')
      const response = await search('Halton')

      const href = `/certificates-of-compliance/${org.organisationId}?obligationYear=2026&type=direct-producers&tab=pending`
      expect(response.payload).toContain(href.replaceAll('&', '&amp;'))

      const detail = await app.get(href)

      expect(detail.statusCode).toBe(statusCodes.ok)
      expect(detail.payload).toContain('Halton Holdings Ltd')
    })

    it('a cancelled-only organisation offers both its current state and its declaration', async () => {
      const org = scenario.byName('Halton Cancelled Ltd')
      const response = await search('Halton Cancelled')

      expect(response.payload).toContain('2 results for')

      const organisationPath = `/certificates-of-compliance/${org.organisationId}?obligationYear=2026&type=direct-producers&tab=pending`
      const declarationPath = `/certificates-of-compliance/${org.organisationId}/certificate/${org.declarationId}?type=direct-producers&tab=pending`

      expect(response.payload).toContain(
        organisationPath.replaceAll('&', '&amp;')
      )
      expect(response.payload).toContain(
        declarationPath.replaceAll('&', '&amp;')
      )

      const organisationPage = await app.get(organisationPath)
      const declarationPage = await app.get(declarationPath)

      expect(organisationPage.statusCode).toBe(statusCodes.ok)
      expect(declarationPage.statusCode).toBe(statusCodes.ok)
      expect(declarationPage.payload).toContain('Halton Cancelled Ltd')
    })
  })

  describe('Excel report download', () => {
    const reportUrl = (organisationType) =>
      `/certificates-of-compliance/download?organisation_type=${organisationType}`

    const DIRECT_PRODUCER_HEADERS = [
      'Organisation name',
      'Organisation ID',
      'Status',
      'Recycling obligations',
      'Percentage met',
      'Total obligation (tonnes)',
      'Date submitted',
      'Date accepted',
      'Accepted by',
      'Cancellations'
    ]

    const CANCELLATION_HEADERS = [
      'Date submitted',
      'Date cancelled',
      'Cancelled by',
      'Reason',
      'Status when cancelled'
    ]

    const blankCancellationBlock = (number) =>
      Object.fromEntries(
        CANCELLATION_HEADERS.map((header) => [
          `Cancellation ${number}: ${header}`,
          null
        ])
      )

    describe.each(['direct-producers', 'compliance-schemes'])(
      'on the %s list page',
      (organisationType) => {
        it.each(['pending', 'accepted', 'not-submitted'])(
          'shows the Download report (Excel) button above the tabs and no CSV link on the %s tab',
          async (tab) => {
            const response = await app.get(
              `/certificates-of-compliance?type=${organisationType}&tab=${tab}`
            )

            expect(response.statusCode).toBe(statusCodes.ok)
            const $ = load(response.payload)
            const button = $('[data-testid="download-report"]')
            expect(button).toHaveLength(1)
            expect(button.text().trim()).toBe('Download report (Excel)')
            expect(button.attr('href')).toBe(
              `/certificates-of-compliance/download?organisation_type=${organisationType}`
            )
            expect(button.nextAll('.govuk-tabs')).toHaveLength(1)
            expect(response.payload).not.toContain('Download list (CSV)')
            expect(response.payload).not.toContain('submission_status=')
          }
        )

        it('shows the download button in Welsh, linking to the Welsh report', async () => {
          const response = await app.get(
            `/certificates-of-compliance?type=${organisationType}&lang=cy`
          )

          expect(response.statusCode).toBe(statusCodes.ok)
          const button = load(response.payload)(
            '[data-testid="download-report"]'
          )
          expect(button.text().trim()).toBe('Lawrlwytho riportio (Excel)')
          expect(button.attr('href')).toBe(
            `/certificates-of-compliance/download?organisation_type=${organisationType}&lang=cy`
          )
        })
      }
    )

    it('redirects to /signin-oidc when unauthenticated', async () => {
      const response = await app.get(reportUrl('direct-producers'), null)

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        '/certificates-of-compliance/signin-oidc'
      )
    })

    it('returns a bad request for an invalid organisation type', async () => {
      const response = await app.get(reportUrl('invalid'))
      expect(response.statusCode).toBe(statusCodes.badRequest)
    })

    it('surfaces a downstream failure as an error response', async () => {
      config.set('mockErrorStatus', statusCodes.internalServerError)
      try {
        const response = await app.get(reportUrl('direct-producers'))
        expect(response.statusCode).toBe(statusCodes.internalServerError)
      } finally {
        config.set('mockErrorStatus', null)
      }
    })

    it('lists every direct producer once under its current status, A to Z, with its cancellations', async () => {
      // Seeded out of name order so a report that kept the API order fails.
      app.given([
        {
          name: 'Delta Producers Ltd',
          status: 'pending',
          reference: '100004',
          dateSubmitted: '2027-01-15',
          history: [{ status: 'cancelled', date: '2026-12-01' }]
        },
        {
          name: 'Alpha Producers Ltd',
          status: 'accepted',
          reference: '100001',
          dateSubmitted: '2027-01-10',
          acceptedDate: '2027-01-20T10:00:00Z',
          acceptedBy: 'Ann Regulator'
        },
        // No obligations calculated yet: blank total.
        {
          name: 'Charlie Producers Ltd',
          status: 'not-submitted',
          reference: '100003',
          obligations: []
        },
        // Cancelled twice and nothing sent since: Not submitted.
        {
          name: 'Bravo Producers Ltd',
          status: 'not-submitted',
          reference: '100002',
          history: [
            {
              status: 'cancelled',
              date: '2026-11-15',
              by: 'Cara Regulator',
              reason: 'Producer requested to cancel'
            },
            {
              status: 'cancelled',
              date: '2026-11-01',
              by: 'Ben Regulator',
              reason: 'Recycling obligations changed'
            }
          ]
        },
        {
          name: 'Other Scheme',
          type: 'compliance-scheme',
          status: 'pending'
        }
      ])

      const response = await app.get(reportUrl('direct-producers'))

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.headers['content-type']).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      )
      expect(response.headers['content-disposition']).toMatch(
        /^attachment; filename="2026-certificates-of-compliance-all-\d{2}-\d{2}-\d{4}\.xlsx"$/
      )

      const { heading, headers, rows } = await loadReport(response.rawPayload)

      expect(heading).toMatch(
        /^All certificate of compliance submissions, [A-Z][a-z]+day \d{1,2} [A-Z][a-z]+$/
      )
      // Bravo's 2 cancellations set the number of blocks.
      expect(headers).toEqual([
        ...DIRECT_PRODUCER_HEADERS,
        ...CANCELLATION_HEADERS,
        ...CANCELLATION_HEADERS
      ])
      expect(rows).toEqual([
        {
          'Organisation name': 'Alpha Producers Ltd',
          'Organisation ID': 100001,
          Status: 'Accepted',
          'Recycling obligations': 'Met',
          'Percentage met': 100,
          // allMet preset: Aluminium 100 + Plastic 200 obligated
          'Total obligation (tonnes)': 300,
          'Date submitted': new Date('2027-01-10T00:00:00Z'),
          'Date accepted': new Date('2027-01-20T00:00:00Z'),
          'Accepted by': 'Ann Regulator',
          Cancellations: 0,
          ...blankCancellationBlock(1),
          ...blankCancellationBlock(2)
        },
        expect.objectContaining({
          'Organisation name': 'Bravo Producers Ltd',
          'Organisation ID': 100002,
          Status: 'Not submitted',
          'Total obligation (tonnes)': 300,
          'Date submitted': null,
          'Date accepted': null,
          'Accepted by': null,
          Cancellations: 2,
          'Cancellation 1: Date submitted': new Date('2026-11-01T00:00:00Z'),
          'Cancellation 1: Date cancelled': new Date('2026-11-01T00:00:00Z'),
          'Cancellation 1: Cancelled by': 'Ben Regulator',
          'Cancellation 1: Reason': 'Recycling obligations changed',
          'Cancellation 1: Status when cancelled': 'Pending',
          'Cancellation 2: Date cancelled': new Date('2026-11-15T00:00:00Z'),
          'Cancellation 2: Cancelled by': 'Cara Regulator',
          'Cancellation 2: Reason': 'Producer requested to cancel',
          'Cancellation 2: Status when cancelled': 'Pending'
        }),
        expect.objectContaining({
          'Organisation name': 'Charlie Producers Ltd',
          Status: 'Not submitted',
          'Total obligation (tonnes)': null,
          Cancellations: 0
        }),
        expect.objectContaining({
          'Organisation name': 'Delta Producers Ltd',
          Status: 'Pending',
          'Date submitted': new Date('2027-01-15T00:00:00Z'),
          'Date accepted': null,
          'Accepted by': null,
          Cancellations: 1,
          'Cancellation 1: Date cancelled': new Date('2026-12-01T00:00:00Z'),
          ...blankCancellationBlock(2)
        })
      ])
    })

    it('names compliance schemes by scheme operator, as the list does, and shows Regulation 43 for submitted schemes only', async () => {
      app.given([
        {
          name: 'Bravo Scheme',
          operatorName: 'Bravo Operator Ltd',
          type: 'compliance-scheme',
          status: 'pending',
          regulation43: true,
          // Accepted, then cancelled, before the pending statement was sent.
          history: [
            {
              status: 'cancelled',
              date: '2026-12-05',
              acceptedAt: '2026-12-02T10:00:00Z',
              by: 'Dan Regulator',
              reason: 'RequestedToCancel'
            }
          ]
        },
        {
          name: 'Alpha Scheme',
          operatorName: 'Alpha Operator Ltd',
          type: 'compliance-scheme',
          status: 'accepted',
          regulation43: false
        },
        {
          name: 'Charlie Scheme',
          operatorName: 'Charlie Operator Ltd',
          type: 'compliance-scheme',
          status: 'not-submitted'
        },
        { name: 'A Direct Producer Ltd', status: 'pending' }
      ])

      const response = await app.get(reportUrl('compliance-schemes'))

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.headers['content-disposition']).toMatch(
        /^attachment; filename="2026-statements-of-compliance-all-\d{2}-\d{2}-\d{4}\.xlsx"$/
      )

      const { heading, headers, rows } = await loadReport(response.rawPayload)

      expect(heading).toMatch(/^All statement of compliance submissions, /)
      expect(headers[3]).toBe('Regulation 43')
      expect(headers[10]).toBe('Cancellations')
      expect(headers.slice(11)).toEqual(CANCELLATION_HEADERS)
      expect(
        rows.map((row) => [
          row['Organisation name'],
          row.Status,
          row['Regulation 43']
        ])
      ).toEqual([
        ['Alpha Operator Ltd', 'Accepted', 'Not compliant'],
        ['Bravo Operator Ltd', 'Pending', 'Compliant'],
        ['Charlie Operator Ltd', 'Not submitted', null]
      ])
      expect(rows[0]).toEqual(
        expect.objectContaining(blankCancellationBlock(1))
      )
      expect(rows[1]).toEqual(
        expect.objectContaining({
          Cancellations: 1,
          'Cancellation 1: Date submitted': new Date('2026-12-05T00:00:00Z'),
          'Cancellation 1: Date cancelled': new Date('2026-12-05T00:00:00Z'),
          'Cancellation 1: Cancelled by': 'Dan Regulator',
          'Cancellation 1: Reason': 'Compliance scheme requested to cancel',
          'Cancellation 1: Status when cancelled': 'Accepted'
        })
      )
    })

    describe('in Welsh', () => {
      const WELSH_DIRECT_PRODUCER_HEADERS = [
        'Enw’r sefydliad',
        'ID y Sefydliad',
        'Statws',
        'Rhwymedigaethau ailgylchu',
        'Canran a gyflawnwyd',
        'Cyfanswm y rhwymedigaeth (tunnell)',
        'Dyddiad cyflwyno',
        'Dyddiad derbyn',
        'Derbyniwyd gan',
        'Cansladau'
      ]

      const WELSH_CANCELLATION_HEADERS = [
        'Dyddiad cyflwyno',
        'Dyddiad canslo',
        'Canslwyd gan',
        'Rheswm',
        'Statws pan gafodd ei ganslo'
      ]

      const welshReportUrl = (organisationType) =>
        `${reportUrl(organisationType)}&lang=cy`

      it('writes a direct producer report in Welsh, with the cancel reasons in Welsh', async () => {
        app.given([
          {
            name: 'Alpha Producers Ltd',
            status: 'accepted',
            acceptedBy: 'Ann Regulator'
          },
          {
            name: 'Bravo Producers Ltd',
            status: 'pending',
            obligations: mixedObligations,
            history: [
              {
                status: 'cancelled',
                date: '2026-12-01',
                acceptedAt: '2026-11-20T10:00:00Z',
                reason: 'Producer requested to cancel'
              }
            ]
          },
          { name: 'Charlie Producers Ltd', status: 'not-submitted' }
        ])

        const response = await app.get(welshReportUrl('direct-producers'))

        expect(response.statusCode).toBe(statusCodes.ok)
        expect(response.headers['content-disposition']).toMatch(
          /^attachment; filename="2026-tystysgrifau-cydymffurfio-holl-\d{2}-\d{2}-\d{4}\.xlsx"$/
        )
        const { heading, headers, rows, worksheet } = await loadReport(
          response.rawPayload
        )
        expect(worksheet.name).toBe('Riportio')
        expect(heading).toMatch(
          /^Pob cyflwyniad tystysgrif cydymffurfio, Dydd [A-Z][a-z]+ \d{1,2} [A-Z][a-z]+$/
        )
        expect(headers).toEqual([
          ...WELSH_DIRECT_PRODUCER_HEADERS,
          ...WELSH_CANCELLATION_HEADERS
        ])
        expect(
          rows.map((row) => [
            row['Enw’r sefydliad'],
            row.Statws,
            row['Rhwymedigaethau ailgylchu']
          ])
        ).toEqual([
          ['Alpha Producers Ltd', 'Wedi Derbyn', 'Cyflawnwyd'],
          ['Bravo Producers Ltd', 'Yn aros', 'Heb gyflawni'],
          ['Charlie Producers Ltd', 'Heb gyflwyno', 'Cyflawnwyd']
        ])
        expect(rows[1]).toEqual(
          expect.objectContaining({
            Cansladau: 1,
            'Cansladau 1: Rheswm':
              'Mae’r Cynhyrchydd wedi gwneud cais i ganslo',
            'Cansladau 1: Statws pan gafodd ei ganslo': 'Wedi Derbyn'
          })
        )
      })

      it('writes a compliance scheme report in Welsh, with Regulation 43', async () => {
        app.given([
          {
            name: 'Alpha Scheme',
            type: 'compliance-scheme',
            status: 'accepted',
            regulation43: true
          },
          {
            name: 'Bravo Scheme',
            type: 'compliance-scheme',
            status: 'pending',
            regulation43: false,
            history: [
              {
                status: 'cancelled',
                date: '2026-12-01',
                reason: 'RequestedToCancel'
              }
            ]
          }
        ])

        const response = await app.get(welshReportUrl('compliance-schemes'))

        expect(response.statusCode).toBe(statusCodes.ok)
        expect(response.headers['content-disposition']).toMatch(
          /^attachment; filename="2026-datganiadau-cydymffurfio-holl-\d{2}-\d{2}-\d{4}\.xlsx"$/
        )
        const { heading, headers, rows } = await loadReport(response.rawPayload)
        expect(heading).toMatch(
          /^Pob cyflwyniad datganiad cydymffurfio, Dydd [A-Z][a-z]+ \d{1,2} [A-Z][a-z]+$/
        )
        expect(headers).toEqual([
          ...WELSH_DIRECT_PRODUCER_HEADERS.slice(0, 3),
          'Rheoliad 43',
          ...WELSH_DIRECT_PRODUCER_HEADERS.slice(3),
          ...WELSH_CANCELLATION_HEADERS
        ])
        expect(rows.map((row) => [row.Statws, row['Rheoliad 43']])).toEqual([
          ['Wedi Derbyn', 'Yn cydymffurfio'],
          ['Yn aros', 'Ddim yn cydymffurfio']
        ])
        expect(rows[1]).toEqual(
          expect.objectContaining({
            'Cansladau 1: Rheswm':
              'Mae’r Cynllun cydymffurfio wedi gwneud cais i ganslo',
            'Cansladau 1: Statws pan gafodd ei ganslo': 'Yn aros'
          })
        )
      })
    })
  })

  describe('mock statefulness — list must not change after accept or cancel', () => {
    it('the pending list is unchanged after accepting a certificate', async () => {
      const scenario = app.given([
        { name: 'Stateless Test Producer', status: 'pending' }
      ])
      const org = scenario.byName('Stateless Test Producer')
      const cookie = await app.signIn()

      const pendingUrl =
        '/certificates-of-compliance?type=direct-producers&tab=pending'
      const acceptedUrl =
        '/certificates-of-compliance?type=direct-producers&tab=accepted'

      const before = await app.get(pendingUrl, cookie)
      expect(before.statusCode).toBe(200)
      // Org is in pending tab and the tab count shows 1
      expect(before.result).toContain('Stateless Test Producer')
      expect(before.result).toContain('Pending (1)')
      expect(before.result).toContain('Accepted (0)')

      const acceptResponse = await postForm(
        `${org.detailPath}/accept`,
        cookie,
        'confirm-accept=yes'
      )
      expect(acceptResponse.statusCode).toBe(302)

      const afterCookie = app.nextCookie(acceptResponse, cookie)

      // Pending tab: org still listed, counts unchanged
      const afterPending = await app.get(pendingUrl, afterCookie)
      expect(afterPending.statusCode).toBe(200)
      expect(afterPending.result).toContain('Stateless Test Producer')
      expect(afterPending.result).toContain('Pending (1)')
      expect(afterPending.result).toContain('Accepted (0)')

      // Accepted tab: org has NOT moved there
      const afterAccepted = await app.get(acceptedUrl, afterCookie)
      expect(afterAccepted.statusCode).toBe(200)
      expect(afterAccepted.result).not.toContain('Stateless Test Producer')
    })

    it('the pending list is unchanged after cancelling a certificate', async () => {
      const scenario = app.given([
        { name: 'Stateless Cancel Producer', status: 'pending' }
      ])
      const org = scenario.byName('Stateless Cancel Producer')
      const cookie = await app.signIn()

      const pendingUrl =
        '/certificates-of-compliance?type=direct-producers&tab=pending'

      const before = await app.get(pendingUrl, cookie)
      expect(before.statusCode).toBe(200)
      expect(before.result).toContain('Stateless Cancel Producer')
      expect(before.result).toContain('Pending (1)')

      const cancelResponse = await cancelDeclaration(org.detailPath, cookie)
      expect(cancelResponse.statusCode).toBe(302)

      // Pending tab: org still listed with the same count — not removed
      const after = await app.get(
        pendingUrl,
        app.nextCookie(cancelResponse, cookie)
      )
      expect(after.statusCode).toBe(200)
      expect(after.result).toContain('Stateless Cancel Producer')
      expect(after.result).toContain('Pending (1)')
    })
  })
})
