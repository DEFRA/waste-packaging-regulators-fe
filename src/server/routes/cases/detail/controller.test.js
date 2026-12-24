import { config } from '#config/config.js'
import { caseManagementHandlers } from '#mocks/case-management/handlers.js'
import { createCaseManagementStore } from '#mocks/case-management/store.js'
import { caseManagementRecords } from '#mocks/case-management/fixtures.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { getMockServer } from '#mocks/server.js'
import { makeCaseRecord } from '#test-helpers/cases-list.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { getRegulatorCaseManagementNation } from '#server/common/helpers/regulator-case-management-nation.js'
import { CANCELLED_STATUS } from '#server/routes/certificatesOfCompliance/common/constants.js'
import { loadDetailPage } from '#server/routes/certificatesOfCompliance/detail/detail.page-object.js'
import {
  CASE_DETAIL_HTML_UNASSIGNED_ASSIGNEE,
  CASE_DETAIL_SUMMARY_ASSIGNED_TO_LABEL,
  CM_CASE_STATE_ACCEPTED,
  CM_CASE_STATE_SUBMITTED,
  CM_SUBMISSION_STATUS_BY_STATE
} from '../common/constants.js'

const PENDING_SUBMISSION_STATUS =
  CM_SUBMISSION_STATUS_BY_STATE[CM_CASE_STATE_SUBMITTED]
const ACCEPTED_SUBMISSION_STATUS =
  CM_SUBMISSION_STATUS_BY_STATE[CM_CASE_STATE_ACCEPTED]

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

function givenCases(records) {
  getMockServer().use(
    ...caseManagementHandlers(createCaseManagementStore(records))
  )
}

// The decision tests declare their own organisation and cases, by who holds them.
function givenDecisionCases(app) {
  const producer = app
    .given([{ name: 'Ashby Producers Ltd', status: 'pending' }])
    .byName('Ashby Producers Ltd')
  const caseFor = (index, overrides = {}) =>
    makeCaseRecord(index, {
      orgId: producer.organisationId,
      sourceSystemId: producer.declarationId,
      ...overrides
    })
  const cases = {
    mine: caseFor(1, {
      assignedToId: MOCK_AUTH_USER_OIDS.en,
      assignedToName: 'James Walker'
    }),
    unassigned: caseFor(2),
    colleagues: caseFor(3, {
      assignedToId: 'caseworker-2',
      assignedToName: 'Sam Patel'
    }),
    accepted: caseFor(4, {
      stateId: 'ACCEPTED',
      isTerminal: true,
      closedById: MOCK_AUTH_USER_OIDS.en
    }),
    cancelled: caseFor(5, {
      stateId: 'CANCELLED',
      isTerminal: true,
      closedById: MOCK_AUTH_USER_OIDS.en
    }),
    acceptedByColleague: caseFor(6, {
      stateId: 'ACCEPTED',
      isTerminal: true,
      closedById: 'caseworker-2'
    })
  }
  givenCases(Object.values(cases))
  return cases
}

describe('#casesDetail', () => {
  const app = setupRegulatorsApp()

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
    givenCases(caseManagementRecords)
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
  })

  it('is not found when case management is disabled', async () => {
    config.set('caseManagement.enabled', false)
    const response = await app.get('/cases/CSoC/01JBR0UNASSIGNEDDP01')
    expect(response.statusCode).toBe(404)
  })

  it('renders submission details for a CSoC case (scenarios 1–2)', async () => {
    const response = await app.get('/cases/CSoC/01JBR0UNASSIGNEDDP01')
    expect(response.statusCode).toBe(200)
    const page = loadDetailPage(response.payload)
    expect(page.heading).toBe('Howco Group plc')
    expect(response.payload).toContain('data-testid="wrc-heading"')
    expect(page.summaryRows.submissionStatus.tag?.text).toBe(
      PENDING_SUBMISSION_STATUS
    )
    expect(page.summaryRows.submissionStatus.tag?.colour).toBe('blue')
    expect(response.payload).toContain(CASE_DETAIL_SUMMARY_ASSIGNED_TO_LABEL)
    expect(response.payload).toContain(CASE_DETAIL_HTML_UNASSIGNED_ASSIGNEE)
    expect(response.payload).toContain('data-testid="obligations-table"')
    expect(response.payload).not.toContain('Case summary')
    expect(response.payload).not.toContain('Case history')
  })

  it('renders pending unassigned compliance scheme with CM submission status and assignee', async () => {
    const response = await app.get('/cases/CSoC/01JBR0UNASSIGNEDSCHEME01')
    expect(response.statusCode).toBe(200)
    const page = loadDetailPage(response.payload)
    expect(page.heading).toBe('GreenCircle Group')
    expect(page.summaryRows.submissionStatus.tag?.text).toBe(
      PENDING_SUBMISSION_STATUS
    )
    expect(page.summaryRows.submissionStatus.tag?.colour).toBe('blue')
    expect(response.payload).toContain(CASE_DETAIL_SUMMARY_ASSIGNED_TO_LABEL)
    expect(response.payload).toContain(CASE_DETAIL_HTML_UNASSIGNED_ASSIGNEE)
    expect(response.payload).toContain('data-testid="regulation-43"')
  })

  it('shows colleague name when pending case is assigned (scenario 3)', async () => {
    const response = await app.get('/cases/CSoC/01JBR0ASSIGNEDDP02')
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('Jason Smith')
    expect(response.payload).toContain(CASE_DETAIL_SUMMARY_ASSIGNED_TO_LABEL)
    expect(response.payload).not.toContain('govuk-hint">Jason Smith')
  })

  it('shows cancelled submission status when the CM case is still submitted', async () => {
    const response = await app.get('/cases/CSoC/01JBR0ASSIGNEDDP02')
    expect(response.statusCode).toBe(200)
    const page = loadDetailPage(response.payload)
    expect(page.heading).toBe('Ashfield Distribution Ltd')
    expect(page.summaryRows.submissionStatus.tag?.text).toBe(CANCELLED_STATUS)
    expect(page.cancellation.present).toBe(true)
    expect(page.cancellation.reason).toBe('Submitted after the deadline.')
  })

  it('shows signed-in regulator name when case assigned to me (scenario 4)', async () => {
    const response = await app.get('/cases/CSoC/01JBR0MYDP01')
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('James Walker')
    expect(response.payload).toContain(CASE_DETAIL_SUMMARY_ASSIGNED_TO_LABEL)
  })

  describe('decision buttons', () => {
    const buttonsShown = (payload) => payload.includes('case-decision-buttons')
    let cases

    beforeEach(() => {
      cases = givenDecisionCases(app)
    })

    it('shows accept and cancel on a pending case assigned to me', async () => {
      const response = await app.get(`/cases/CSoC/${cases.mine.id}`)

      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain(
        `href="/cases/CSoC/${cases.mine.id}/accept"`
      )
      expect(response.payload).toContain(
        `href="/cases/CSoC/${cases.mine.id}/cancel/reason"`
      )
      expect(response.payload).toContain('Accept certificate')
      expect(response.payload).toContain('Cancel certificate')
    })

    it.each([
      ['a pending case nobody has', 'unassigned'],
      ['a pending case assigned to a colleague', 'colleagues'],
      ['an accepted case', 'accepted'],
      ['a cancelled case', 'cancelled']
    ])('shows no buttons on %s', async (_label, key) => {
      const response = await app.get(`/cases/CSoC/${cases[key].id}`)

      expect(response.statusCode).toBe(200)
      expect(buttonsShown(response.payload)).toBe(false)
      expect(response.payload).not.toContain('/accept"')
      expect(response.payload).not.toContain('/cancel/reason"')
    })
  })

  it('returns not found for an unknown case id', async () => {
    const response = await app.get('/cases/CSoC/unknown-case-id')
    expect(response.statusCode).toBe(404)
  })

  it('returns not found when route case type does not match', async () => {
    const response = await app.get('/cases/Other/01JBR0UNASSIGNEDDP01')
    expect(response.statusCode).toBe(404)
  })

  it('returns not found for a case in another nation', async () => {
    const response = await app.get('/cases/CSoC/01JBR0WALESDP01')
    expect(response.statusCode).toBe(404)
  })

  it('renders accepted compliance scheme case without assignee (scenario 5)', async () => {
    const response = await app.get('/cases/CSoC/01JBR0ACCEPTEDSCHEME01')
    expect(response.statusCode).toBe(200)
    const page = loadDetailPage(response.payload)
    expect(page.summaryRows.submissionStatus.tag?.text).toBe(
      ACCEPTED_SUBMISSION_STATUS
    )
    expect(page.accepted.present).toBe(true)
    expect(page.accepted.acceptedBy).toBe('Case Worker One')
    expect(response.payload).not.toContain(
      CASE_DETAIL_SUMMARY_ASSIGNED_TO_LABEL
    )
  })

  it('renders cancelled direct producer case without assignee (scenario 6)', async () => {
    const response = await app.get('/cases/CSoC/01JBR0CANCELLEDDP01')
    expect(response.statusCode).toBe(200)
    const page = loadDetailPage(response.payload)
    expect(page.heading).toBe('Ashfield Distribution Ltd')
    expect(page.summaryRows.submissionStatus.tag?.text).toBe(CANCELLED_STATUS)
    expect(page.cancellation.present).toBe(true)
    expect(page.cancellation.cancelledBy).toBe('James Walker')
    expect(page.cancellation.reason).toBe('Submitted after the deadline.')
    expect(response.payload).not.toContain(
      CASE_DETAIL_SUMMARY_ASSIGNED_TO_LABEL
    )
  })

  it('renders Welsh copy with lang=cy', async () => {
    const response = await app.get('/cases/CSoC/01JBR0UNASSIGNEDDP01?lang=cy')
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('2026 tystysgrif cydymffurfio')
    expect(response.payload).not.toContain('Crynodeb yr achos')
  })

  it('shows submission unavailable when the declaration is missing', async () => {
    givenCases([
      {
        ...caseManagementRecords[0],
        id: '01JBR0MISSINGDECL',
        sourceSystemId: 'does-not-exist'
      }
    ])

    const response = await app.get('/cases/CSoC/01JBR0MISSINGDECL')
    expect(response.statusCode).toBe(200)
    expect(response.payload).toContain('data-testid="submission-unavailable"')
    expect(response.payload).toContain('Submission details are unavailable')
  })

  it('returns CM not-found as user not-found, not service unavailable', async () => {
    const response = await app.get('/cases/CSoC/01JBR0WALESDP01')
    expect(response.statusCode).toBe(404)
    expect(response.payload).not.toContain('Sorry, the service is unavailable')
  })

  it('is forbidden when the regulator has no Case Management nation', async () => {
    getRegulatorCaseManagementNation.mockReturnValueOnce(null)
    const response = await app.get('/cases/CSoC/01JBR0UNASSIGNEDDP01')
    expect(response.statusCode).toBe(403)
  })

  describe('list tab in links', () => {
    let cases

    beforeEach(() => {
      cases = givenDecisionCases(app)
    })

    it('keeps only an allowed type and tab in the back link and the decision links', async () => {
      const response = await app.get(
        `/cases/CSoC/${cases.mine.id}?type=evil&tab=completed`
      )

      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('href="/cases?tab=completed"')
      expect(response.payload).toContain(
        `href="/cases/CSoC/${cases.mine.id}/accept?tab=completed"`
      )
      expect(response.payload).not.toContain('href="/cases?type=evil')
    })
  })

  describe('after a decision', () => {
    let cases
    const REFUSED_TEXT = 'This case is no longer assigned to you'
    const titleOf = (payload) =>
      payload.match(/<title>\s*([^<]*?)\s*<\/title>/)?.[1]

    beforeEach(() => {
      cases = givenDecisionCases(app)
    })

    // Makes a decision, then opens the page it redirects to with the same session.
    async function decideThenOpen(path, payload) {
      const decision = await app.post(path, payload)
      const cookie = app.nextCookie(decision, app.authCookie)
      const page = await app.get(decision.headers.location, cookie)
      return { page, cookie: app.nextCookie(page, cookie) }
    }

    it('shows the accepted banner once', async () => {
      const { page, cookie } = await decideThenOpen(
        `/cases/CSoC/${cases.mine.id}/accept`,
        'confirm-accept=yes'
      )

      expect(page.statusCode).toBe(200)
      expect(page.payload).toContain('govuk-notification-banner--success')
      expect(page.payload).toContain('Certificate accepted')
      expect(page.payload).not.toContain('govuk-error-summary')

      const again = await app.get(`/cases/CSoC/${cases.mine.id}`, cookie)
      expect(again.payload).not.toContain('Certificate accepted')
    })

    it('shows the cancelled banner', async () => {
      const { page } = await decideThenOpen(
        `/cases/CSoC/${cases.mine.id}/cancel`,
        'cancel-reason=producer-request'
      )

      expect(page.payload).toContain('Certificate cancelled')
      expect(page.payload).toContain('wrc-notification-banner--cancelled')
      expect(page.payload).not.toContain('govuk-notification-banner--success')
      expect(page.payload).toMatch(
        /<div class="govuk-notification-banner wrc-notification-banner--cancelled"[^>]*role="alert"/
      )
    })

    it.each([
      [
        'accepting a case I accepted',
        'accepted',
        'accept',
        'confirm-accept=yes'
      ],
      [
        'cancelling a case I cancelled',
        'cancelled',
        'cancel',
        'cancel-reason=producer-request'
      ]
    ])(
      'goes back without the error after %s',
      async (_label, key, step, payload) => {
        const { page } = await decideThenOpen(
          `/cases/CSoC/${cases[key].id}/${step}`,
          payload
        )

        expect(page.statusCode).toBe(200)
        expect(page.payload).not.toContain('govuk-error-summary')
        expect(page.payload).not.toContain(REFUSED_TEXT)
        expect(titleOf(page.payload)).not.toMatch(/^Error: /)
      }
    )

    it('shows the refused error once, with the error title prefix', async () => {
      const { page, cookie } = await decideThenOpen(
        `/cases/CSoC/${cases.colleagues.id}/accept`,
        'confirm-accept=yes'
      )

      expect(page.statusCode).toBe(200)
      expect(page.payload).toContain('govuk-error-summary')
      expect(page.payload).toContain(REFUSED_TEXT)
      expect(titleOf(page.payload)).toMatch(/^Error: /)
      expect(page.payload).not.toContain('govuk-notification-banner')

      const again = await app.get(`/cases/CSoC/${cases.colleagues.id}`, cookie)
      expect(again.payload).not.toContain(REFUSED_TEXT)
      expect(titleOf(again.payload)).not.toMatch(/^Error: /)
    })

    it('shows the refused error on a case a colleague has closed', async () => {
      const { page } = await decideThenOpen(
        `/cases/CSoC/${cases.acceptedByColleague.id}/accept`,
        'confirm-accept=yes'
      )

      expect(page.statusCode).toBe(200)
      expect(page.payload).toContain('govuk-error-summary')
      expect(page.payload).toContain(REFUSED_TEXT)
      expect(titleOf(page.payload)).toMatch(/^Error: /)
    })

    it.each([
      ['shows the refused error', 'a colleague', 'caseworker-2', true],
      ['shows no error', 'me', MOCK_AUTH_USER_OIDS.en, false]
    ])(
      '%s when Case Management refuses because the case was closed meanwhile by %s',
      async (_outcome, _who, closedById, showsError) => {
        const store = createCaseManagementStore(Object.values(cases))
        vi.spyOn(store, 'applyAction').mockReturnValue({
          ok: false,
          status: 409,
          title: 'Action not allowed',
          detail: 'Closed meanwhile.'
        })
        getMockServer().use(...caseManagementHandlers(store))

        const refused = await app.post(
          `/cases/CSoC/${cases.mine.id}/accept`,
          'confirm-accept=yes'
        )
        givenCases([
          {
            ...cases.mine,
            stateId: 'ACCEPTED',
            isTerminal: true,
            assignedToId: null,
            assignedToName: null,
            closedById
          }
        ])
        const page = await app.get(
          refused.headers.location,
          app.nextCookie(refused, app.authCookie)
        )

        expect(page.statusCode).toBe(200)
        expect(page.payload.includes(REFUSED_TEXT)).toBe(showsError)
        expect(page.payload.includes('govuk-error-summary')).toBe(showsError)
        expect(/^Error: /.test(titleOf(page.payload))).toBe(showsError)
        expect(page.payload).not.toContain('govuk-notification-banner')
      }
    )

    it('uses the Welsh error title prefix, with the English text until it is translated', async () => {
      const { page } = await decideThenOpen(
        `/cases/CSoC/${cases.colleagues.id}/accept?lang=cy`,
        'confirm-accept=yes'
      )

      expect(page.payload).toContain('govuk-error-summary')
      expect(titleOf(page.payload)).toMatch(/^Gwall: /)
      expect(page.payload).toContain(REFUSED_TEXT)
    })

    it('does not show a message meant for another case', async () => {
      const refused = await app.post(
        `/cases/CSoC/${cases.colleagues.id}/accept`,
        'confirm-accept=yes'
      )
      const cookie = app.nextCookie(refused, app.authCookie)

      const other = await app.get(`/cases/CSoC/${cases.mine.id}`, cookie)

      expect(other.payload).not.toContain('govuk-error-summary')
      expect(other.payload).not.toContain(REFUSED_TEXT)
    })

    it('keeps a message for its case when another case is opened first', async () => {
      const decided = await app.post(
        `/cases/CSoC/${cases.mine.id}/accept`,
        'confirm-accept=yes'
      )
      const refused = await app.post(
        `/cases/CSoC/${cases.colleagues.id}/accept`,
        'confirm-accept=yes',
        app.nextCookie(decided, app.authCookie)
      )
      const cookie = app.nextCookie(refused, app.authCookie)

      const other = await app.get(`/cases/CSoC/${cases.unassigned.id}`, cookie)
      const own = await app.get(
        `/cases/CSoC/${cases.colleagues.id}`,
        app.nextCookie(other, cookie)
      )
      const ownAccepted = await app.get(
        `/cases/CSoC/${cases.mine.id}`,
        app.nextCookie(own, app.nextCookie(other, cookie))
      )

      expect(own.payload).toContain(REFUSED_TEXT)
      expect(ownAccepted.payload).toContain('Certificate accepted')
    })

    it('shows nothing on a plain visit', async () => {
      const response = await app.get(`/cases/CSoC/${cases.mine.id}`)

      expect(response.payload).not.toContain('govuk-error-summary')
      expect(response.payload).not.toContain('govuk-notification-banner')
    })
  })
})
