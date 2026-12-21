import { vi } from 'vitest'
import { statusCodes } from '#server/common/constants/status-codes.js'
import { ApiError } from '#services/apiBaseClient/api-error.js'
import * as detailService from './detail.service.js'
import { loadDetailPage } from './detail.page-object.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { materialRow } from '#test-helpers/msw/obligations.js'
import { getCancelReasonLabel } from '../cancel/reasons.js'
import { NO_DATA, NOT_APPLICABLE } from '../common/constants.js'

// The organisations every assertion below traces back to are declared once in
// the shared world, so the input that produces each asserted value is visible
// here rather than in a per-scenario fixture.
const GLASS_BREAKDOWN_MATERIALS = new Set(['Glass', 'GlassRemelt'])

// A fully-met set of obligations with varied tonnages, so the material and totals assertions
// are distinctive and trace back to these numbers.
const metObligations = [
  materialRow('Aluminium', 215, 215),
  materialRow('Paper', 870, 870),
  materialRow('Plastic', 1740, 1740),
  materialRow('Steel', 365, 365),
  materialRow('Wood', 80, 80),
  materialRow('GlassRemelt', 420, 420),
  materialRow('Glass', 220, 220)
]
const metMaterials = metObligations.filter(
  (o) => !GLASS_BREAKDOWN_MATERIALS.has(o.material)
)
// Total includes all materials: non-glass + synthetic Glass (= GlassRemelt + Glass)
const metTotalObligated = metObligations.reduce(
  (sum, o) => sum + o.tonnages.obligated,
  0
)
const metTotalAccepted = metObligations.reduce(
  (sum, o) => sum + o.tonnages.accepted,
  0
)

const mixedObligations = [
  materialRow('Aluminium', 215, 215, 'Met'),
  materialRow('Plastic', 1740, 1500, 'NotMet')
]

const PENDING_DP_NAME = 'Marlow Packaging Ltd'

describe('#certificatesOfComplianceDetailController', () => {
  const app = setupRegulatorsApp()

  let pendingDp
  let mixedDp
  let pendingCs
  let acceptedDp
  let acceptedCs
  let notSubmitted
  let acceptedOnly
  let cancelledOnly
  let emptyHistoryDp
  let missingRegulatorNameDp
  let notSubmittedWithHistory

  // A fresh world each test, so an action in one test never leaks into the next.
  beforeEach(() => {
    const scenario = app.given([
      {
        name: PENDING_DP_NAME,
        reference: '551234',
        companiesHouseNumber: '12345678',
        status: 'pending',
        obligations: metObligations,
        submitter: 'Dana Fielding',
        dateSubmitted: '2027-01-31',
        history: [
          {
            status: 'accepted',
            at: '2026-02-13T09:42:00Z',
            by: 'Alex Prior'
          },
          {
            status: 'cancelled',
            at: '2026-05-22T14:18:00Z',
            by: 'Alex Prior',
            reason: 'Submitted late'
          }
        ]
      },
      {
        name: 'Halden Producers Ltd',
        status: 'pending',
        obligations: mixedObligations
      },
      {
        name: 'EcoPack Group',
        type: 'compliance-scheme',
        companiesHouseNumber: 'CS_GENERATED_0923795',
        status: 'pending',
        regulation43: false,
        history: [
          {
            status: 'accepted',
            at: '2026-03-04T11:05:00Z',
            by: 'Alex Prior'
          },
          {
            status: 'cancelled',
            at: '2026-05-12T13:30:00Z',
            by: 'Alex Prior',
            reason: 'Discrepancy'
          }
        ]
      },
      {
        name: 'Oakfield Producers Ltd',
        reference: '552030',
        status: 'accepted',
        acceptedBy: 'James Walker',
        acceptedDate: '2027-01-15T14:30:00Z'
      },
      {
        name: 'Nationwide Packaging Group',
        type: 'compliance-scheme',
        status: 'accepted',
        regulation43: true,
        acceptedBy: 'James Walker',
        acceptedDate: '2027-01-12T12:05:00Z'
      },
      {
        name: 'Seaford Producers Ltd',
        reference: '670001',
        status: 'not-submitted',
        companiesHouseNumber: null
      },
      {
        name: 'Hillcrest Producers Ltd',
        status: 'accepted',
        listed: false,
        submitted: false,
        acceptedBy: 'James Walker',
        acceptedDate: '2026-04-15T11:20:00Z'
      },
      {
        name: 'Brookvale Producers Ltd',
        status: 'cancelled',
        listed: false,
        submitter: 'Test Submitter C',
        cancelledBy: 'James Walker',
        cancelledDate: '2026-04-08T10:00:00Z',
        cancelledReason: 'Information could not be verified'
      },
      { name: 'Lone Producers Ltd', status: 'pending' },
      {
        name: 'Riverside Producers Ltd',
        status: 'pending',
        history: [
          {
            status: 'accepted',
            at: '2026-02-01T09:00:00Z',
            by: ''
          },
          {
            status: 'cancelled',
            at: '2026-03-01T10:00:00Z',
            by: '',
            reason: 'Details could not be verified'
          }
        ]
      },
      {
        name: 'Kingsway Producers Ltd',
        status: 'not-submitted',
        history: [
          {
            status: 'cancelled',
            at: '2026-06-10T09:00:00Z',
            by: 'James Walker',
            reason: 'Tonnages could not be verified'
          }
        ]
      }
    ])

    pendingDp = scenario.byName(PENDING_DP_NAME)
    mixedDp = scenario.byName('Halden Producers Ltd')
    pendingCs = scenario.byName('EcoPack Group')
    acceptedDp = scenario.byName('Oakfield Producers Ltd')
    acceptedCs = scenario.byName('Nationwide Packaging Group')
    notSubmitted = scenario.byName('Seaford Producers Ltd')
    acceptedOnly = scenario.byName('Hillcrest Producers Ltd')
    cancelledOnly = scenario.byName('Brookvale Producers Ltd')
    emptyHistoryDp = scenario.byName('Lone Producers Ltd')
    missingRegulatorNameDp = scenario.byName('Riverside Producers Ltd')
    notSubmittedWithHistory = scenario.byName('Kingsway Producers Ltd')
  })

  it('should return a 200 status code', async () => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.statusCode).toBe(statusCodes.ok)
  })

  it('should redirect to /signin-oidc when unauthenticated', async () => {
    const response = await app.get(pendingDp.detailPath, null)
    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe(
      '/certificates-of-compliance/signin-oidc'
    )
  })

  describe('Backlink', () => {
    it.each([
      { type: 'direct-producers', tab: 'pending' },
      { type: 'direct-producers', tab: 'accepted' },
      { type: 'direct-producers', tab: 'not-submitted' },
      { type: 'compliance-schemes', tab: 'pending' },
      { type: 'compliance-schemes', tab: 'accepted' },
      { type: 'compliance-schemes', tab: 'not-submitted' }
    ])(
      'should preserve type=$type and tab=$tab in the backlink',
      async ({ type, tab }) => {
        const url = `${pendingDp.detailPath}?type=${type}&tab=${tab}`
        const response = await app.get(url)

        const expectedBacklink = `/certificates-of-compliance?type=${type}&amp;tab=${tab}`

        expect(response.payload).toContain(`href="${expectedBacklink}"`)
      }
    )

    it('should not append query parameters if they are not provided', async () => {
      const response = await app.get(pendingDp.detailPath)

      expect(response.payload).toContain(`href="/certificates-of-compliance"`)
    })
  })

  describe('parseObligationYearQuery', () => {
    it('passes obligationYear to the service when id is missing and query is present', async () => {
      const spy = vi.spyOn(
        detailService,
        'getCertificateOfComplianceDetailViewModel'
      )
      await app.get(notSubmitted.detailPath)
      expect(spy).toHaveBeenCalledWith(
        expect.any(String),
        undefined, // id
        expect.objectContaining({ obligationYear: 2026 })
      )
      spy.mockRestore()
    })

    it('passes undefined obligationYear when id is missing but query is empty', async () => {
      const spy = vi.spyOn(
        detailService,
        'getCertificateOfComplianceDetailViewModel'
      )
      const path = notSubmitted.detailPath.split('?')[0]
      await app.get(`${path}?obligationYear=`)
      expect(spy).toHaveBeenCalledWith(
        expect.any(String),
        undefined, // id
        expect.objectContaining({ obligationYear: undefined })
      )
      spy.mockRestore()
    })

    it('returns 400 and does not call the service when obligationYear is invalid', async () => {
      const spy = vi.spyOn(
        detailService,
        'getCertificateOfComplianceDetailViewModel'
      )
      const path = notSubmitted.detailPath.split('?')[0]
      const response = await app.get(`${path}?obligationYear=abc`)
      expect(response.statusCode).toBe(400)
      expect(spy).not.toHaveBeenCalled()
      spy.mockRestore()
    })
  })

  describe('query validation', () => {
    const SQLI_PAYLOAD = encodeURIComponent(
      'case randomblob(10000000) when not null then 1 else 1 end'
    )

    it.each([
      ['SQLi type on detail', (p) => `${p.decl}?type=${SQLI_PAYLOAD}`],
      ['unknown type on detail', (p) => `${p.decl}?type=everyone`],
      ['SQLi tab on detail', (p) => `${p.decl}?tab=${SQLI_PAYLOAD}`],
      ['unknown tab on detail', (p) => `${p.decl}?tab=cancelled`],
      [
        'SQLi obligationYear on detail',
        (p) => `${p.decl}?obligationYear=${SQLI_PAYLOAD}`
      ],
      ['SQLi lang on detail', (p) => `${p.decl}?lang=en-GB'%20OR%201%3D1`],
      [
        'repeated type on detail',
        (p) => `${p.decl}?type=direct-producers&type=compliance-schemes`
      ],
      ['SQLi type on unsubmitted', (p) => `${p.org}?type=${SQLI_PAYLOAD}`],
      [
        'SQLi obligationYear on unsubmitted',
        (p) => `${p.org}?obligationYear=${SQLI_PAYLOAD}`
      ],
      [
        'short obligationYear on unsubmitted',
        (p) => `${p.org}?obligationYear=26`
      ],
      ['unknown tab on unsubmitted', (p) => `${p.org}?tab=everything`],
      ['invalid lang on unsubmitted', (p) => `${p.org}?lang=bad!lang`]
    ])(
      'returns 400 for %s without calling the service',
      async (_label, buildUrl) => {
        const spy = vi.spyOn(
          detailService,
          'getCertificateOfComplianceDetailViewModel'
        )
        const paths = {
          decl: pendingDp.detailPath,
          org: notSubmitted.detailPath.split('?')[0]
        }
        const response = await app.get(buildUrl(paths))
        expect(response.statusCode).toBe(400)
        expect(spy).not.toHaveBeenCalled()
        spy.mockRestore()
      }
    )
  })

  it.each([
    {
      description: '"Back to all submissions" as the backlink text',
      expected: 'Back to all submissions'
    },
    {
      description:
        'the compliance type label in the caption for a direct producer',
      expected: '2026 certificate of compliance'
    },
    {
      description: 'the company name as the heading',
      expected: PENDING_DP_NAME
    }
  ])('should render $description', async ({ expected }) => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.payload).toContain(expected)
  })

  it('should render the compliance type label in the caption for a compliance scheme', async () => {
    const response = await app.get(pendingCs.detailPath)
    expect(response.payload).toContain('2026 statement of compliance')
  })

  it('should render the recycling obligations status', async () => {
    const response = await app.get(mixedDp.detailPath)
    expect(response.payload).toContain('Not met')
  })

  it('should not render Regulation 43 for a direct producer', async () => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.payload).not.toContain('Regulation 43')
  })

  it('should render a red Not compliant Regulation 43 tag for a pending compliance scheme', async () => {
    const response = await app.get(pendingCs.detailPath)
    expect(response.payload).toContain('Regulation 43')
    expect(response.payload).toContain('Not compliant')
    expect(response.payload).toContain('govuk-tag--red')
  })

  it('should render a green Compliant Regulation 43 tag for an accepted compliance scheme', async () => {
    const response = await app.get(acceptedCs.detailPath)
    expect(response.payload).toContain('Regulation 43')
    expect(response.payload).toContain('Compliant')
    expect(response.payload).toContain('govuk-tag--green')
  })

  it('should render the not complied Regulation 43 statement for a not compliant compliance scheme', async () => {
    const response = await app.get(pendingCs.detailPath)
    expect(response.payload).toContain(
      'EcoPack Group declared they have not complied with all other requirements in regulation 43.'
    )
  })

  it('should render the complied Regulation 43 statement for a compliant compliance scheme', async () => {
    const response = await app.get(acceptedCs.detailPath)
    expect(response.payload).toContain(
      'Nationwide Packaging Group declared they have complied with all other requirements in regulation 43.'
    )
  })

  it('should render the formatted date declaration was submitted', async () => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.payload).toContain('31 January 2027 at 00:00')
  })

  it('should render the organisation type', async () => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.payload).toContain('Direct producer')
  })

  it('should render the organisation ID', async () => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.payload).toContain(pendingDp.reference)
  })

  it('should render the Companies House link when a company number is present', async () => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.payload).toContain('View on Companies House')
    expect(response.payload).toContain('company/12345678')
  })

  it('should render the Companies House link for a compliance scheme declaration', async () => {
    const response = await app.get(pendingCs.detailPath)
    expect(response.payload).toContain('View on Companies House')
    expect(response.payload).toContain('company/CS_GENERATED_0923795')
  })

  it('should not render the Companies House link when company number is No data', async () => {
    const response = await app.get(notSubmitted.detailPath)
    expect(response.payload).toContain('No data')
    expect(response.payload).not.toContain('View on Companies House')
  })

  it('should render the declaration signer name', async () => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.payload).toContain('Dana Fielding')
  })

  it('should render all main material names in the recycling obligations table', async () => {
    const response = await app.get(pendingDp.detailPath)
    const displayNames = {
      Paper: 'Paper, board or fibre-based composite material'
    }
    for (const obligation of metMaterials) {
      const expected = displayNames[obligation.material] ?? obligation.material
      expect(response.payload).toContain(expected)
    }
  })

  it('should render non-zero material obligation tonnages', async () => {
    const response = await app.get(pendingDp.detailPath)
    for (const obligation of metMaterials) {
      if (obligation.tonnages.obligated > 0) {
        expect(response.payload).toContain(
          String(obligation.tonnages.obligated)
        )
      }
    }
  })

  it('should render material totals row', async () => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.payload).toContain(String(metTotalObligated))
    expect(response.payload).toContain(String(metTotalAccepted))
  })

  it('should render glass breakdown material display names', async () => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.payload).toContain('Glass remelt')
    expect(response.payload).toContain('Remaining glass')
  })

  it('should render two Totals rows — one per table', async () => {
    const response = await app.get(pendingDp.detailPath)
    const occurrences = (response.payload.match(/Totals/g) ?? []).length
    expect(occurrences).toBeGreaterThanOrEqual(2)
  })

  it('should render action buttons for a pending certificate', async () => {
    const response = await app.get(pendingDp.detailPath)
    expect(response.payload).toContain('Accept certificate')
    expect(response.payload).toContain('Cancel certificate')
    expect(response.payload).toContain(`href="${pendingDp.detailPath}/accept"`)
    expect(response.payload).toContain(
      `href="${pendingDp.detailPath}/cancel/reason"`
    )
  })

  it('should render cancel only for an accepted certificate', async () => {
    const response = await app.get(acceptedDp.detailPath)
    expect(response.payload).not.toContain('Accept certificate')
    expect(response.payload).toContain('Cancel certificate')
    expect(response.payload).toContain(
      `href="${acceptedDp.detailPath}/cancel/reason"`
    )
  })

  describe('Submission status label', () => {
    it('renders the Submission status label for a submitted declaration', async () => {
      const response = await app.get(pendingDp.detailPath)
      expect(response.payload).toContain('Submission status')
    })

    it('renders a blue Pending tag for a submitted (pending review) declaration', async () => {
      const response = await app.get(pendingDp.detailPath)
      expect(response.payload).toContain('govuk-tag--blue')
      expect(response.payload).toContain('Pending')
    })

    it('renders a green Accepted tag for an accepted declaration', async () => {
      const response = await app.get(acceptedDp.detailPath)
      expect(response.payload).toContain(
        '<strong class="govuk-tag govuk-tag--green">Accepted</strong>'
      )
      expect(response.payload).toContain('Accepted')
    })

    it('renders a grey Not submitted tag for an unsubmitted organisation', async () => {
      const response = await app.get(notSubmitted.detailPath)
      expect(response.payload).toContain('govuk-tag--grey')
      expect(response.payload).toContain('Not submitted')
    })

    it('renders the Submission status label for an unsubmitted organisation', async () => {
      const response = await app.get(notSubmitted.detailPath)
      expect(response.payload).toContain('Submission status')
    })

    it('does not render Submitted on or Name on account for an unsubmitted organisation', async () => {
      const { summaryRows } = loadDetailPage(
        (await app.get(notSubmitted.detailPath)).payload
      )
      expect(summaryRows.submittedOn.present).toBe(false)
      expect(summaryRows.nameOnAccount.present).toBe(false)
    })

    it('renders Submitted on and Name on account for a submitted declaration', async () => {
      const { summaryRows } = loadDetailPage(
        (await app.get(acceptedDp.detailPath)).payload
      )
      expect(summaryRows.submittedOn.present).toBe(true)
      expect(summaryRows.nameOnAccount.present).toBe(true)
    })
  })

  describe('Accepted outcome summary', () => {
    it('renders submission status, accepted by, and accepted date for an accepted direct producer', async () => {
      const response = await app.get(acceptedDp.detailPath)
      expect(response.payload).toContain('Submission status')
      expect(response.payload).toContain('Accepted by')
      expect(response.payload).toContain('Accepted date')
      expect(response.payload).toContain('James Walker')
      expect(response.payload).toContain('15 January 2027 at 14:30')
    })

    it('renders submission status for an accepted compliance scheme', async () => {
      const response = await app.get(acceptedCs.detailPath)
      expect(response.payload).toContain('Submission status')
      expect(response.payload).toContain('Accepted by')
      expect(response.payload).toContain('James Walker')
      expect(response.payload).toContain('12 January 2027 at 12:05')
    })
  })

  describe('Cancellation reason locale', () => {
    it('displays a Welsh stored reason in English on the cancellation summary', async () => {
      const welshReason = getCancelReasonLabel(
        'DirectProducer',
        'producer-request',
        'cy'
      )
      const scenario = app.given([
        {
          name: 'Locale Reason Producers Ltd',
          status: 'cancelled',
          listed: false,
          cancelledBy: 'James Walker',
          cancelledDate: '2026-04-08T10:00:00Z',
          cancelledReason: welshReason
        }
      ])
      const org = scenario.byName('Locale Reason Producers Ltd')
      const response = await app.get(org.detailPath)
      const { cancellation, currentYear } = loadDetailPage(response.payload)

      expect(cancellation.present).toBe(true)
      expect(cancellation.reason).toBe('Producer requested to cancel')
      expect(response.payload).not.toContain(welshReason)
      expect(response.payload).not.toContain('Current year')
      expect(currentYear.rows).toHaveLength(0)
    })
  })

  describe('Current year history', () => {
    it('renders the Current year heading', async () => {
      const response = await app.get(pendingDp.detailPath)
      expect(response.payload).toContain('Current year')
    })

    it('renders the empty-state message when there are no prior submissions', async () => {
      const response = await app.get(emptyHistoryDp.detailPath)
      expect(response.payload).toContain('No previous submissions')
    })

    it('renders the accepted declaration in current year when there is no separate history', async () => {
      const response = await app.get(acceptedDp.detailPath)
      expect(response.payload).toContain('15 January 2027 at 14:30')
      expect(response.payload).toContain('James Walker')
      expect(response.payload).not.toContain('No previous submissions')
    })

    it('renders the Date actioned column heading', async () => {
      const response = await app.get(pendingDp.detailPath)
      expect(response.payload).toContain('Date actioned')
    })

    it('renders an Accepted-only page with the green tag, regulator name, and Not applicable reason', async () => {
      const response = await app.get(acceptedOnly.detailPath)
      const { currentYear } = loadDetailPage(response.payload)

      expect(response.payload).toContain('15 April 2026 at 12:20')
      expect(response.payload).toContain(
        '<strong class="govuk-tag govuk-tag--green">Accepted</strong>'
      )
      expect(currentYear.rows).toHaveLength(1)
      expect(currentYear.rows[0].by).toBe('James Walker')
      expect(currentYear.rows[0].reason).toBe(NOT_APPLICABLE)
    })

    it('does not render the Current year section on a cancelled submission', async () => {
      const response = await app.get(cancelledOnly.detailPath)
      const { currentYear } = loadDetailPage(response.payload)

      expect(response.payload).toContain('govuk-tag govuk-tag--yellow')
      expect(response.payload).not.toContain('Current year')
      expect(response.payload).not.toContain('No previous submissions')
      expect(currentYear.rows).toHaveLength(0)
    })

    it('renders the cancellation details on a cancelled submission', async () => {
      const response = await app.get(cancelledOnly.detailPath)
      const { cancellation } = loadDetailPage(response.payload)

      expect(cancellation.present).toBe(true)
      expect(cancellation.cancelledBy).toBe('James Walker')
      expect(cancellation.cancelledDate).toBe('8 April 2026 at 11:00')
      expect(cancellation.reason).toBe('Information could not be verified')
    })

    it('renders No data in By when the regulator name is missing for both decisions', async () => {
      const response = await app.get(missingRegulatorNameDp.detailPath)
      const { currentYear } = loadDetailPage(response.payload)

      expect(currentYear.rows).toHaveLength(2)
      for (const row of currentYear.rows) {
        expect(row.by).toBe(NO_DATA)
      }
      expect(
        currentYear.rows.find((row) => row.action === 'Accepted')?.reason
      ).toBe(NOT_APPLICABLE)
      expect(
        currentYear.rows.find((row) => row.action === 'Cancelled')?.reason
      ).toBe('Details could not be verified')
    })

    it('renders the empty-state message for a not submitted organisation with no decisions', async () => {
      const response = await app.get(notSubmitted.detailPath)
      const { currentYear } = loadDetailPage(response.payload)

      expect(currentYear.rows).toHaveLength(0)
      expect(response.payload).toContain('No previous submissions')
    })

    it('renders the current year decisions for a not submitted organisation', async () => {
      const response = await app.get(notSubmittedWithHistory.detailPath)
      const { currentYear } = loadDetailPage(response.payload)

      expect(response.payload).toContain('Not submitted')
      expect(response.payload).not.toContain('No previous submissions')
      expect(currentYear.rows).toHaveLength(1)
      expect(currentYear.rows[0]).toMatchObject({
        date: '10 June 2026 at 10:00',
        action: 'Cancelled',
        by: 'James Walker',
        reason: 'Tonnages could not be verified',
        viewSubmissionUrl: notSubmittedWithHistory.history[0].url,
        viewSubmissionTarget: '_blank'
      })
    })

    it('renders both Accepted and Cancelled rows when the org has both', async () => {
      const response = await app.get(pendingDp.detailPath)
      expect(response.payload).toContain('13 February 2026 at 09:42')
      expect(response.payload).toContain('22 May 2026 at 15:18')
    })

    it('shows the accepted history row at the same time as the accepted date', async () => {
      const response = await app.get(acceptedOnly.detailPath)
      const { accepted, currentYear } = loadDetailPage(response.payload)

      expect(accepted.acceptedDate).toBe('15 April 2026 at 12:20')
      expect(currentYear.rows[0].date).toBe(accepted.acceptedDate)
    })

    it('renders rows in the order returned by the API (newest first)', async () => {
      const response = await app.get(pendingDp.detailPath)
      const cancelledIdx = response.payload.indexOf('22 May 2026 at 15:18')
      const acceptedIdx = response.payload.indexOf('13 February 2026 at 09:42')
      expect(cancelledIdx).toBeGreaterThan(-1)
      expect(acceptedIdx).toBeGreaterThan(-1)
      expect(cancelledIdx).toBeLessThan(acceptedIdx)
    })

    it('renders a View submission link on each current year row', async () => {
      const response = await app.get(pendingDp.detailPath)
      const { currentYear } = loadDetailPage(response.payload)

      expect(currentYear.rows).toHaveLength(2)
      for (const row of currentYear.rows) {
        if (row.action === 'Cancelled') {
          expect(row.viewSubmissionUrl).toBeTruthy()
          expect(row.viewSubmissionTarget).toBe('_blank')
        } else {
          expect(row.viewSubmissionUrl).toBeUndefined()
        }
      }
      expect(response.payload).toContain('View submission (opens in new tab)')
    })

    it('links each current year row to the declaration that action was taken on', async () => {
      const response = await app.get(pendingDp.detailPath)
      const { currentYear } = loadDetailPage(response.payload)

      expect(currentYear.rows[0].viewSubmissionUrl).toBe(
        pendingDp.history.find((h) => h.action === 'Cancelled').url
      )
      expect(currentYear.rows[1].viewSubmissionUrl).toBeUndefined()
    })

    it('links compliance scheme current year rows to prior accepted and cancelled declarations', async () => {
      const response = await app.get(pendingCs.detailPath)
      const { currentYear } = loadDetailPage(response.payload)

      expect(currentYear.rows).toHaveLength(2)
      expect(currentYear.rows[0].viewSubmissionUrl).toBe(
        pendingCs.history.find((h) => h.action === 'Cancelled').url
      )
      expect(currentYear.rows[1].viewSubmissionUrl).toBeUndefined()
    })

    it('loads the cancelled submission without the Current year section when following a current year View submission link', async () => {
      const listResponse = await app.get(pendingDp.detailPath)
      const { currentYear } = loadDetailPage(listResponse.payload)
      const cancelledLink = currentYear.rows.find(
        (row) => row.action === 'Cancelled'
      )?.viewSubmissionUrl

      const detailResponse = await app.get(cancelledLink)
      const cancelledPage = loadDetailPage(detailResponse.payload)

      expect(detailResponse.statusCode).toBe(statusCodes.ok)
      expect(cancelledPage.summaryRows.submissionStatus?.tag?.text).toBe(
        'Cancelled'
      )
      expect(detailResponse.payload).not.toContain('Current year')
    })

    it('does not link an Accepted-only current year row to a submission', async () => {
      const response = await app.get(acceptedOnly.detailPath)
      const { currentYear } = loadDetailPage(response.payload)

      expect(currentYear.rows).toHaveLength(1)
      expect(currentYear.rows[0].viewSubmissionUrl).toBeUndefined()
    })

    it('does not render View submission links when the current year table is empty', async () => {
      const response = await app.get(emptyHistoryDp.detailPath)
      expect(response.payload).not.toContain('View submission')
    })
  })

  describe('Scrollable panes', () => {
    it('wraps the obligations table in a moj-scrollable-pane', async () => {
      const response = await app.get(pendingDp.detailPath)
      expect(response.payload).toContain(
        '<div class="moj-scrollable-pane" role="region" aria-label="Recycling obligations by material, in tonnes" tabindex="0">'
      )
    })

    it('wraps the glass breakdown table in a moj-scrollable-pane', async () => {
      const response = await app.get(pendingDp.detailPath)
      expect(response.payload).toContain(
        '<div class="moj-scrollable-pane" role="region" aria-label="Glass recycling obligation breakdown by material, in tonnes" tabindex="0">'
      )
    })

    it('wraps the current year history table in a moj-scrollable-pane', async () => {
      const response = await app.get(pendingDp.detailPath)
      expect(response.payload).toContain(
        '<div class="moj-scrollable-pane" role="region" aria-label="Current year submission history" tabindex="0">'
      )
    })
  })

  it('should render an error page when the obligations API returns 500', async () => {
    vi.spyOn(
      detailService,
      'getCertificateOfComplianceDetailViewModel'
    ).mockRejectedValueOnce(
      ApiError.from({
        message: 'waste-obligations API request failed with status 500',
        status: 500,
        serviceName: 'waste-obligations'
      })
    )

    const response = await app.get(pendingDp.detailPath)

    expect(response.statusCode).toBe(statusCodes.internalServerError)
    expect(response.payload).toContain(
      'Sorry, there is a problem with the service'
    )
    vi.restoreAllMocks()
  })

  it('should render a service unavailable page when the obligations API returns 503', async () => {
    vi.spyOn(
      detailService,
      'getCertificateOfComplianceDetailViewModel'
    ).mockRejectedValueOnce(
      ApiError.from({
        message: 'waste-obligations API request failed with status 503',
        status: statusCodes.serviceUnavailable,
        serviceName: 'waste-obligations'
      })
    )

    const response = await app.get(pendingDp.detailPath)

    expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    expect(response.payload).toContain('Sorry, the service is unavailable')
    vi.restoreAllMocks()
  })
})
