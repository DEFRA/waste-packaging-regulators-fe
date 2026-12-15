import { load } from 'cheerio'
import { vi } from 'vitest'

vi.mock('#services/govuk-notify.service.js', async (importOriginal) => {
  const { createCancellationEmailNotifyModuleMock } =
    await import('#test-helpers/cancellation-email-notify.mock.js')
  return createCancellationEmailNotifyModuleMock(importOriginal)
})

import { config } from '#config/config.js'
import { caseManagementHandlers } from '#mocks/case-management/handlers.js'
import { createCaseManagementStore } from '#mocks/case-management/store.js'
import { caseManagementRecords } from '#mocks/case-management/fixtures.js'
import { getMockServer } from '#mocks/server.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'

// Cases from the shared Case Management fixtures, named by who holds them.
const MINE = '01JBR0MYDP01'
const MINE_ACME = '01JBR0MYDP02'
const COLLEAGUES = '01JBR0ASSIGNEDDP02'
const UNASSIGNED = '01JBR0UNASSIGNEDDP01'
const REFUSED_TEXT =
  'Action could not be taken as case is assigned to another user'

// Every step goes where the previous page points: a link, a form's action or
// a redirect, so the pages are tested as they are wired together.
describe('case decisions — journey', () => {
  const app = setupRegulatorsApp()
  let store

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
    store = createCaseManagementStore(caseManagementRecords)
    vi.spyOn(store, 'applyAction')
    getMockServer().use(...caseManagementHandlers(store))
  })

  afterEach(() => {
    config.set('caseManagement.enabled', false)
    vi.restoreAllMocks()
  })

  // A browser session: keeps the session cookie from response to response.
  function browse() {
    let cookie = app.authCookie
    const keep = (response) => {
      cookie = app.nextCookie(response, cookie)
      return response
    }
    return {
      get: async (url) => keep(await app.get(url, cookie)),
      post: async (url, payload) => keep(await app.post(url, payload, cookie)),
      follow: async (response) =>
        keep(await app.get(response.headers.location, cookie))
    }
  }

  const page = (response) => load(response.payload)
  const buttonHref = (response, text) =>
    page(response)(
      `[data-testid="case-decision-buttons"] a:contains("${text}")`
    ).attr('href')
  const formAction = (response) =>
    page(response)('main form[method="post"]').attr('action')
  const errorSummary = (response) =>
    page(response)('.govuk-error-summary').text().replace(/\s+/g, ' ').trim()
  const bannerHeading = (response) =>
    page(response)('.govuk-notification-banner__title').text().trim()

  it('the assignee accepts a case from its details page', async () => {
    const browser = browse()
    const details = await browser.get(`/cases/CSoC/${MINE}`)

    const acceptPage = await browser.get(
      buttonHref(details, 'Accept certificate')
    )
    expect(acceptPage.statusCode).toBe(200)

    const decided = await browser.post(
      formAction(acceptPage),
      'confirm-accept=yes'
    )
    const after = await browser.follow(decided)

    expect(after.statusCode).toBe(200)
    expect(bannerHeading(after)).toBe('Certificate accepted')
    expect(store.applyAction).toHaveBeenCalledWith(
      MINE,
      'accept',
      expect.any(Object),
      expect.any(Object)
    )
  })

  it('the assignee cancels a case, checking the email preview on the way', async () => {
    const browser = browse()
    const details = await browser.get(`/cases/CSoC/${MINE_ACME}`)

    const reasonPage = await browser.get(
      buttonHref(details, 'Cancel certificate')
    )
    const toCheck = await browser.post(
      formAction(reasonPage),
      'cancel-reason=obligations-changed'
    )
    const checkPage = await browser.follow(toCheck)
    expect(checkPage.statusCode).toBe(200)

    const previewHref = page(checkPage)('a[target="_blank"]').attr('href')
    const preview = await browser.get(previewHref)
    expect(preview.statusCode).toBe(200)

    const reason = page(checkPage)('input[name="cancel-reason"]').val()
    const decided = await browser.post(
      formAction(checkPage),
      `cancel-reason=${reason}`
    )
    const after = await browser.follow(decided)

    expect(bannerHeading(after)).toBe('Certificate cancelled')
    expect(store.applyAction).toHaveBeenCalledWith(
      MINE_ACME,
      'cancel',
      expect.objectContaining({
        decision: { reason: expect.any(String) }
      }),
      expect.any(Object)
    )
  })

  it.each([
    ['a colleague’s case', COLLEAGUES],
    ['an unassigned case', UNASSIGNED]
  ])('anyone but the assignee sees no buttons on %s', async (_label, id) => {
    const details = await browse().get(`/cases/CSoC/${id}`)

    expect(details.statusCode).toBe(200)
    expect(page(details)('[data-testid="case-decision-buttons"]')).toHaveLength(
      0
    )
  })

  it('a case that changes hands before the decision shows the error and makes no decision', async () => {
    const browser = browse()
    const details = await browser.get(`/cases/CSoC/${MINE}`)
    const acceptPage = await browser.get(
      buttonHref(details, 'Accept certificate')
    )

    // A colleague takes the case while the accept page is open.
    store.applyAction.mockReturnValue({
      ok: false,
      status: 409,
      title: 'Not assigned to caller',
      detail: 'Assigned to someone else meanwhile.'
    })
    const decided = await browser.post(
      formAction(acceptPage),
      'confirm-accept=yes'
    )
    const after = await browser.follow(decided)

    expect(after.statusCode).toBe(200)
    expect(errorSummary(after)).toContain(REFUSED_TEXT)
    expect(page(after)('.govuk-notification-banner')).toHaveLength(0)

    const refreshed = await browser.get(decided.headers.location)
    expect(errorSummary(refreshed)).toBe('')
  })
})
