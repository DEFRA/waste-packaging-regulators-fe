import { statusCodes } from '#server/common/constants/status-codes.js'
import { ApiError } from '#services/apiBaseClient/api-error.js'

vi.mock('#services/govuk-notify.service.js', async (importOriginal) => {
  const { createCancellationEmailNotifyModuleMock } =
    await import('#test-helpers/cancellation-email-notify.mock.js')
  return createCancellationEmailNotifyModuleMock(importOriginal)
})

vi.mock('../actions/cancel.service.js', () => ({
  cancelComplianceDeclaration: vi.fn().mockResolvedValue(undefined)
}))

import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { cancelComplianceDeclaration } from '../actions/cancel.service.js'
import {
  loadReasonPage,
  loadCheckPage,
  loadEmailPreviewPage
} from './cancel.page-object.js'

// The declarations, and the recipient contacts the email preview lists, are
// declared inline so every asserted value traces back to this input.
const approved = (firstName, lastName, email, telephoneNumber) => ({
  firstName,
  lastName,
  email,
  telephoneNumber,
  serviceRole: 'Approved Person'
})
const ORGS = [
  {
    name: 'Kelmscott Producers Ltd',
    status: 'pending',
    submitter: 'Nadia Roche',
    persons: [
      approved(
        'Catherine',
        'Morris',
        'catherine.morris@howco.test',
        '020 7946 0100'
      ),
      approved('James', 'Wright', 'james.wright@howco.test', '020 7946 0109'),
      {
        userId: 'scenario-user-0',
        firstName: 'Nadia',
        lastName: 'Roche',
        email: 'nadia.roche@scenario.test',
        serviceRole: 'Delegated Person'
      }
    ]
  },
  {
    name: 'Perrenar Compliance Operators',
    type: 'compliance-scheme',
    status: 'pending',
    submitter: 'Owen Pryce',
    persons: [
      approved('Jane', 'Doe', 'jane.doe@ecopack.co.uk', '020 7946 0110'),
      {
        userId: 'scenario-user-1',
        firstName: 'Owen',
        lastName: 'Pryce',
        email: 'owen.pryce@scenario.test',
        serviceRole: 'Delegated Person'
      }
    ]
  },
  { name: 'Quenby Producers Ltd', status: 'cancelled', listed: false }
]
const itemOf = (org) => ({
  organisationId: org.organisationId,
  id: org.declarationId,
  documentType: org.type === 'ComplianceScheme' ? 'statement' : 'certificate',
  name: org.name
})

const reasonUrlFor = (item) =>
  `/certificates-of-compliance/${item.organisationId}/${item.documentType}/${item.id}/cancel/reason`
const checkUrlFor = (item) =>
  `/certificates-of-compliance/${item.organisationId}/${item.documentType}/${item.id}/cancel/check`
const emailPreviewUrlFor = (item, reason = 'producer-request') =>
  `/certificates-of-compliance/${item.organisationId}/${item.documentType}/${item.id}/cancel/email-preview?reason=${reason}`
// The cancellation itself posts to the bare …/cancel resource.
const actionUrlFor = (item) =>
  `/certificates-of-compliance/${item.organisationId}/${item.documentType}/${item.id}/cancel`
const detailUrlFor = (item) =>
  `/certificates-of-compliance/${item.organisationId}/${item.documentType}/${item.id}`

describe('certificates of compliance — cancel', () => {
  const app = setupRegulatorsApp()
  let DP_ITEM
  let CS_ITEM
  let CANCELLED_ITEM

  // Fresh scenario per test so a cancellation in one test never leaks into the next.
  beforeEach(() => {
    const scenario = app.given(ORGS)
    DP_ITEM = itemOf(scenario.byName('Kelmscott Producers Ltd'))
    CS_ITEM = itemOf(scenario.byName('Perrenar Compliance Operators'))
    CANCELLED_ITEM = itemOf(scenario.byName('Quenby Producers Ltd'))
  })

  // Choose a reason, then confirm — the two POSTs that make up a cancellation.
  // The reason travels in the form body, not the session.
  async function cancel(item, reason, cookie) {
    await app.post(reasonUrlFor(item), `cancel-reason=${reason}`, cookie)
    return app.post(actionUrlFor(item), `cancel-reason=${reason}`, cookie)
  }

  describe('GET reason page', () => {
    it('redirects unauthenticated users to /signin-oidc', async () => {
      const response = await app.get(reasonUrlFor(DP_ITEM), null)
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        '/certificates-of-compliance/signin-oidc'
      )
    })

    it('renders the reason radios with certificate wording for a Direct Producer', async () => {
      const cookie = await app.signIn()
      const response = await app.get(reasonUrlFor(DP_ITEM), cookie)
      const page = loadReasonPage(response.payload)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(page.heading).toBe(
        `Why are you cancelling ${DP_ITEM.name}'s certificate?`
      )
      expect(page.reasons.map((r) => r.value)).toEqual([
        'incorrect-signer',
        'obligations-changed',
        'submitted-early',
        'producer-request'
      ])
      expect(page.reasons[0].hint).toBe(
        'Name entered is not an approved or delegated person'
      )
      expect(page.reasons[2].label).toBe(
        'Producer can meet recycling obligations'
      )
      expect(page.hasCsrfToken).toBe(true)
    })

    it('renders the reason radios with statement wording for a Compliance Scheme', async () => {
      const cookie = await app.signIn()
      const response = await app.get(reasonUrlFor(CS_ITEM), cookie)
      const page = loadReasonPage(response.payload)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(page.heading).toBe(
        `Why are you cancelling ${CS_ITEM.name}'s statement?`
      )
      expect(page.reasons[2].label).toBe(
        'Compliance scheme can meet recycling obligations'
      )
    })

    it('pre-selects no reason on first load', async () => {
      const cookie = await app.signIn()
      const response = await app.get(reasonUrlFor(DP_ITEM), cookie)
      const page = loadReasonPage(response.payload)

      expect(page.reasons.every((r) => !r.checked)).toBe(true)
    })

    it('pre-selects the reason carried in the URL', async () => {
      const cookie = await app.signIn()
      const response = await app.get(
        `${reasonUrlFor(DP_ITEM)}?reason=obligations-changed`,
        cookie
      )
      const page = loadReasonPage(response.payload)

      const checked = page.reasons.filter((r) => r.checked).map((r) => r.value)
      expect(checked).toEqual(['obligations-changed'])
    })

    it('preserves type and tab query parameters in the backlink', async () => {
      const cookie = await app.signIn()
      const response = await app.get(
        `${reasonUrlFor(DP_ITEM)}?type=direct-producers&tab=pending`,
        cookie
      )
      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain(
        `${detailUrlFor(DP_ITEM)}?type=direct-producers&amp;tab=pending`
      )
    })

    it('redirects to the detail page when the declaration is already cancelled', async () => {
      const cookie = await app.signIn()
      const response = await app.get(reasonUrlFor(CANCELLED_ITEM), cookie)
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(detailUrlFor(CANCELLED_ITEM))
    })
  })

  describe('POST reason page', () => {
    it('redirects unauthenticated users to /signin-oidc', async () => {
      const response = await app.post(
        reasonUrlFor(DP_ITEM),
        'cancel-reason=producer-request',
        await app.anonCrumb()
      )
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        '/certificates-of-compliance/signin-oidc'
      )
    })

    it('rejects a request with no CSRF token', async () => {
      const response = await app.rawInject({
        method: 'POST',
        url: reasonUrlFor(DP_ITEM),
        payload: 'cancel-reason=producer-request',
        headers: { 'content-type': 'application/x-www-form-urlencoded' }
      })
      expect(response.statusCode).toBe(statusCodes.forbidden)
    })

    it('re-renders with an error summary when no reason is selected', async () => {
      const cookie = await app.signIn()
      const response = await app.post(reasonUrlFor(DP_ITEM), '', cookie)
      const page = loadReasonPage(response.payload)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(page.error.title).toBe('There is a problem')
      expect(page.error.message).toBe(
        'Select why you are cancelling this certificate'
      )
      expect(page.error.href).toBe('#cancel-reason')
    })

    it('re-renders with statement wording in the error for a Compliance Scheme', async () => {
      const cookie = await app.signIn()
      const response = await app.post(reasonUrlFor(CS_ITEM), '', cookie)

      expect(loadReasonPage(response.payload).error.message).toBe(
        'Select why you are cancelling this statement'
      )
    })

    it('re-renders when an unrecognised reason is submitted', async () => {
      const cookie = await app.signIn()
      const response = await app.post(
        reasonUrlFor(DP_ITEM),
        'cancel-reason=nonsense',
        cookie
      )
      const page = loadReasonPage(response.payload)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(page.error.message).toBe(
        'Select why you are cancelling this certificate'
      )
    })

    it('redirects to the check page when a valid reason is selected', async () => {
      const cookie = await app.signIn()
      const response = await app.post(
        reasonUrlFor(DP_ITEM),
        'cancel-reason=producer-request',
        cookie
      )
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        `${checkUrlFor(DP_ITEM)}?reason=producer-request`
      )
    })

    it('redirects to the check page preserving type and tab query parameters', async () => {
      const cookie = await app.signIn()
      const response = await app.post(
        `${reasonUrlFor(DP_ITEM)}?type=direct-producers&tab=pending`,
        'cancel-reason=producer-request',
        cookie
      )
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        `${checkUrlFor(DP_ITEM)}?type=direct-producers&tab=pending&reason=producer-request`
      )
    })
  })

  describe('GET check page', () => {
    it('redirects to the reason page when no reason is in the URL', async () => {
      const cookie = await app.signIn()
      const response = await app.get(checkUrlFor(DP_ITEM), cookie)
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(reasonUrlFor(DP_ITEM))
    })

    it('redirects to the detail page when the declaration is already cancelled', async () => {
      const cookie = await app.signIn()
      const response = await app.get(checkUrlFor(CANCELLED_ITEM), cookie)
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(detailUrlFor(CANCELLED_ITEM))
    })

    it('shows the selected reason, a Change link and inset text for a Direct Producer', async () => {
      const cookie = await app.signIn()
      const response = await app.get(
        `${checkUrlFor(DP_ITEM)}?reason=producer-request`,
        cookie
      )
      const page = loadCheckPage(response.payload)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(page.heading).toBe('Confirm and send cancellation email')
      expect(page.organisation).toBe(DP_ITEM.name)
      expect(page.reason.value).toBe('Producer requested to cancel')
      // Change link carries the reason back to the reason page for pre-selection.
      expect(page.reason.changeUrl).toBe(
        `${reasonUrlFor(DP_ITEM)}?reason=producer-request`
      )
      // The reason is carried into the action POST via a hidden field.
      expect(page.hiddenReason).toBe('producer-request')
      // …and in the action URL, so it survives a sign-in round trip.
      expect(page.formAction).toBe(
        `${actionUrlFor(DP_ITEM)}?reason=producer-request`
      )
      expect(page.emailLink).toBe(
        'View the cancellation email (opens in new tab)'
      )
      expect(page.emailLinkHref).toBe(
        emailPreviewUrlFor(DP_ITEM, 'producer-request')
      )
      expect(page.insetText).toContain(
        "we'll cancel the certificate and email the person who submitted it"
      )
      expect(page.confirmButton).toBe('Confirm and send')
    })

    it('posts to the action URL preserving type and tab query parameters', async () => {
      const cookie = await app.signIn()
      const response = await app.get(
        `${checkUrlFor(DP_ITEM)}?type=direct-producers&tab=pending&reason=producer-request`,
        cookie
      )

      expect(loadCheckPage(response.payload).formAction).toBe(
        `${actionUrlFor(DP_ITEM)}?type=direct-producers&tab=pending&reason=producer-request`
      )
    })

    it('shows statement inset text for a Compliance Scheme', async () => {
      const cookie = await app.signIn()
      const response = await app.get(
        `${checkUrlFor(CS_ITEM)}?reason=producer-request`,
        cookie
      )

      expect(loadCheckPage(response.payload).insetText).toContain(
        "we'll cancel the statement and email the person who submitted it"
      )
    })
  })

  describe('GET email preview', () => {
    it('redirects unauthenticated users to /signin-oidc', async () => {
      const response = await app.get(emailPreviewUrlFor(DP_ITEM), null)
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        '/certificates-of-compliance/signin-oidc'
      )
    })

    it('redirects to the reason page when no reason is in the URL', async () => {
      const cookie = await app.signIn()
      const response = await app.get(
        `/certificates-of-compliance/${DP_ITEM.organisationId}/${DP_ITEM.documentType}/${DP_ITEM.id}/cancel/email-preview`,
        cookie
      )
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(reasonUrlFor(DP_ITEM))
    })

    it('links preview stylesheet and crest from the application public path', async () => {
      const cookie = await app.signIn()
      const response = await app.get(emailPreviewUrlFor(DP_ITEM), cookie)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toContain(
        'href="/certificates-of-compliance/public/assets/stylesheets/email-preview.css"'
      )
      expect(response.payload).toContain(
        'src="/certificates-of-compliance/public/assets/images/govuk-crest.svg"'
      )

      const css = await app.get('/public/assets/stylesheets/email-preview.css')
      expect(css.statusCode).toBe(statusCodes.ok)
      expect(css.payload).toContain('background-color: #e8ebed')
    })

    it('lists submitter and primary contact emails and renders personalisation from the Notify preview for a direct producer', async () => {
      const cookie = await app.signIn()
      const response = await app.get(emailPreviewUrlFor(DP_ITEM), cookie)
      const page = loadEmailPreviewPage(response.payload)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(page.toLine).toBe(
        'catherine.morris@howco.test, nadia.roche@scenario.test'
      )
      expect(page.bodyHtml).toContain('Catherine')
      expect(page.bodyHtml).toContain('Morris')
      expect(page.bodyHtml).toContain('ea@environment-agency.gov.uk')
      expect(page.bodyHtml).toContain('<h2>Preview section</h2>')
    })

    it('lists submitter and primary contact emails and renders personalisation from the Notify preview for a compliance scheme', async () => {
      const cookie = await app.signIn()
      const response = await app.get(emailPreviewUrlFor(CS_ITEM), cookie)
      const page = loadEmailPreviewPage(response.payload)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(page.toLine).toBe(
        'jane.doe@ecopack.co.uk, owen.pryce@scenario.test'
      )
      expect(page.bodyHtml).toContain('Jane')
      expect(page.bodyHtml).toContain('Doe')
      expect(page.bodyHtml).toContain('ea@environment-agency.gov.uk')
      expect(page.bodyHtml).toContain('<h2>Preview section</h2>')
    })
  })

  describe('GET cancel (return from sign-in)', () => {
    beforeEach(() => {
      vi.mocked(cancelComplianceDeclaration).mockClear()
    })

    it('redirects to the check page with the reason and does not cancel', async () => {
      const cookie = await app.signIn()
      const response = await app.get(
        `${actionUrlFor(DP_ITEM)}?reason=producer-request`,
        cookie
      )

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        `${checkUrlFor(DP_ITEM)}?reason=producer-request`
      )
      expect(cancelComplianceDeclaration).not.toHaveBeenCalled()
    })

    it('preserves type, tab and Welsh locale on the check page redirect', async () => {
      const cookie = await app.signIn()
      const response = await app.get(
        `${actionUrlFor(DP_ITEM)}?type=direct-producers&tab=pending&reason=producer-request&lang=cy`,
        cookie
      )

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        `${checkUrlFor(DP_ITEM)}?type=direct-producers&tab=pending&reason=producer-request&lang=cy`
      )
    })

    it('redirects to the check page without a reason when none is provided', async () => {
      const cookie = await app.signIn()
      const response = await app.get(actionUrlFor(DP_ITEM), cookie)

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(checkUrlFor(DP_ITEM))
    })
  })

  describe('POST cancel (the action)', () => {
    beforeEach(() => {
      vi.mocked(cancelComplianceDeclaration).mockClear()
    })

    it('redirects unauthenticated users to /signin-oidc', async () => {
      const response = await app.post(
        actionUrlFor(DP_ITEM),
        '',
        await app.anonCrumb()
      )
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        '/certificates-of-compliance/signin-oidc'
      )
    })

    it('rejects a request with no CSRF token', async () => {
      const response = await app.rawInject({
        method: 'POST',
        url: actionUrlFor(DP_ITEM)
      })
      expect(response.statusCode).toBe(statusCodes.forbidden)
    })

    it('redirects to the reason page when no reason is submitted', async () => {
      const cookie = await app.signIn()
      const response = await app.post(actionUrlFor(DP_ITEM), '', cookie)
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(reasonUrlFor(DP_ITEM))
    })

    it('records the cancellation and shows the cancelled banner', async () => {
      const cookie = await app.signIn()
      const cancelResponse = await cancel(DP_ITEM, 'producer-request', cookie)

      expect(cancelResponse.statusCode).toBe(302)
      expect(cancelResponse.headers.location).toBe(detailUrlFor(DP_ITEM))

      const detailResponse = await app.get(
        detailUrlFor(DP_ITEM),
        app.nextCookie(cancelResponse, cookie)
      )

      expect(detailResponse.statusCode).toBe(statusCodes.ok)
      expect(detailResponse.payload).toContain('Certificate cancelled')
      expect(detailResponse.payload).toContain(
        'wrc-notification-banner--cancelled'
      )
    })

    it('redirects to the detail page preserving type and tab query parameters', async () => {
      const cookie = await app.signIn()
      // Use the raw app.post instead of the cancel() helper which does reason -> action sequentially
      // We only care about the action endpoint preserving the url here
      const cancelResponse = await app.post(
        `${actionUrlFor(DP_ITEM)}?type=direct-producers&tab=pending`,
        'cancel-reason=producer-request',
        cookie
      )

      expect(cancelResponse.statusCode).toBe(302)
      expect(cancelResponse.headers.location).toBe(
        `${detailUrlFor(DP_ITEM)}?type=direct-producers&tab=pending`
      )
    })

    it('sends the English reason label to the Obligations API when the UI locale is Welsh', async () => {
      const cookie = await app.signIn()
      const response = await app.post(
        `${actionUrlFor(CS_ITEM)}?lang=cy`,
        'cancel-reason=producer-request',
        cookie
      )

      expect(response.statusCode).toBe(302)
      expect(cancelComplianceDeclaration).toHaveBeenCalledOnce()
      expect(cancelComplianceDeclaration.mock.calls[0][3]).toBe(
        'Compliance scheme requested to cancel'
      )
    })

    it('surfaces service unavailable when cancelComplianceDeclaration fails with an unavailable ApiError', async () => {
      cancelComplianceDeclaration.mockRejectedValueOnce(
        new ApiError({
          status: statusCodes.serviceUnavailable,
          message: 'Cancel unavailable'
        })
      )

      const cookie = await app.signIn()
      const response = await app.post(
        actionUrlFor(DP_ITEM),
        'cancel-reason=producer-request',
        cookie
      )

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })

    it('surfaces internal server error when cancelComplianceDeclaration fails with a 500 ApiError', async () => {
      cancelComplianceDeclaration.mockRejectedValueOnce(
        new ApiError({
          status: statusCodes.internalServerError,
          message: 'Cancel broke'
        })
      )

      const cookie = await app.signIn()
      const response = await app.post(
        actionUrlFor(DP_ITEM),
        'cancel-reason=producer-request',
        cookie
      )

      expect(response.statusCode).toBe(statusCodes.internalServerError)
    })
  })

  describe('query validation', () => {
    const SQLI_PAYLOAD = encodeURIComponent(
      'case randomblob(10000000) when not null then 1 else 1 end'
    )

    beforeEach(() => {
      vi.mocked(cancelComplianceDeclaration).mockClear()
    })

    it.each([
      ['type', `?type=${SQLI_PAYLOAD}`],
      ['tab', '?tab=invalid'],
      ['lang', '?lang=bad!lang'],
      ['reason', `?reason=${SQLI_PAYLOAD}`],
      ['repeated reason', '?reason=producer-request&reason=submitted-early']
    ])('returns 400 across cancel routes for invalid %s', async (name, qs) => {
      const cookie = await app.signIn()
      const emailPreviewUrl =
        name === 'reason' || name === 'repeated reason'
          ? `${emailPreviewUrlFor(DP_ITEM, 'producer-request').split('?')[0]}${qs}`
          : `${emailPreviewUrlFor(DP_ITEM, 'producer-request')}&${qs.slice(1)}`
      const responses = await Promise.all([
        app.get(`${reasonUrlFor(DP_ITEM)}${qs}`, cookie),
        app.post(
          `${reasonUrlFor(DP_ITEM)}${qs}`,
          'cancel-reason=producer-request',
          cookie
        ),
        app.get(`${checkUrlFor(DP_ITEM)}${qs}`, cookie),
        app.get(emailPreviewUrl, cookie),
        app.get(`${actionUrlFor(DP_ITEM)}${qs}`, cookie),
        app.post(
          `${actionUrlFor(DP_ITEM)}${qs}`,
          'cancel-reason=producer-request',
          cookie
        )
      ])

      for (const response of responses) {
        expect(response.statusCode).toBe(statusCodes.badRequest)
      }
      expect(cancelComplianceDeclaration).not.toHaveBeenCalled()
    })
  })
})
