import * as cheerio from 'cheerio'

import { config } from '#config/config.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { givenCases, makeCaseRecord } from '#test-helpers/cases-list.js'

describe('Assigned to me tab', () => {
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
    'shows only cases assigned to me for %s, accurate count, and Unassign button',
    async (type, producerType) => {
      const otherType =
        producerType === 'DIRECT_PRODUCER'
          ? 'COMPLIANCE_SCHEME'
          : 'DIRECT_PRODUCER'
      const myCases = Array.from({ length: 10 }, (_, index) =>
        makeCaseRecord(index + 1, {
          producerType,
          assignedToId: MOCK_AUTH_USER_OIDS.en,
          assignedToName: 'James Walker'
        })
      )
      const otherUserCase = makeCaseRecord(11, {
        producerType,
        assignedToId: 'caseworker-2',
        assignedToName: 'Jason Smith',
        displayData: {
          organisationName: { value: 'Jason Assigned Ltd', type: 'string' }
        }
      })
      const wrongProducerTypeCase = makeCaseRecord(12, {
        producerType: otherType,
        assignedToId: MOCK_AUTH_USER_OIDS.en,
        assignedToName: 'James Walker',
        displayData: {
          organisationName: {
            value: 'Other Producer Type Ltd',
            type: 'string'
          }
        }
      })
      const unassignedCase = makeCaseRecord(13, {
        producerType,
        displayData: {
          organisationName: { value: 'Still Unassigned Ltd', type: 'string' }
        }
      })
      givenCases([
        ...myCases,
        otherUserCase,
        wrongProducerTypeCase,
        unassignedCase
      ])

      const response = await app.get(`/cases?type=${type}&tab=assigned-to-me`)

      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('Unassigned (1)')
      expect(response.payload).toContain(
        'aria-current="page">Assigned to me (10)'
      )
      expect(response.payload).toContain(
        '<strong>10</strong>\n        cases assigned to you'
      )
      expect(response.payload).toContain('Unassign\n</button>')
      const $ = cheerio.load(response.payload)
      expect(
        $(
          `form[action="/cases/unassign?type=${type}&tab=assigned-to-me"] button[type="submit"]`
        ).attr('data-prevent-double-click')
      ).toBe('true')
      expect(response.payload).toContain('name="CSRFToken"')
      expect(response.payload).not.toContain('Assign to me')
      expect(response.payload).toContain('id="select-all" data-case-select-all')
      expect(response.payload).not.toContain('id="select-all" data-todo')
      expect(response.payload).toContain(
        `name="caseIds" value="${myCases[0].id}" data-case-select-item`
      )
      expect(response.payload).toContain(
        myCases[0].displayData.organisationName.value
      )
      expect(response.payload).toContain(
        `href="/cases/CSoC/${myCases[0].id}?type=${type}&amp;tab=assigned-to-me"`
      )
      expect(response.payload).toContain(
        myCases[9].displayData.organisationName.value
      )
      expect(response.payload).not.toContain('Jason Assigned Ltd')
      expect(response.payload).not.toContain('Other Producer Type Ltd')
      expect(response.payload).not.toContain('Still Unassigned Ltd')
    }
  )

  it('paginates assigned-to-me cases in pages of 20, oldest first', async () => {
    givenCases(
      Array.from({ length: 25 }, (_, index) =>
        makeCaseRecord(index + 1, {
          assignedToId: MOCK_AUTH_USER_OIDS.en,
          assignedToName: 'James Walker'
        })
      )
    )

    const page1 = await app.get('/cases?tab=assigned-to-me')
    const page2 = await app.get('/cases?tab=assigned-to-me&page=2')

    const $page1 = cheerio.load(page1.payload)
    expect($page1('input[name="caseIds"]')).toHaveLength(20)
    expect(page1.payload).toContain('Assigned to me (25)')
    expect(page1.payload).toContain('Producer 025 Ltd')
    expect(page1.payload).toContain('Producer 006 Ltd')
    expect(page1.payload).not.toContain('Producer 005 Ltd')
    expect($page1('nav.govuk-pagination')).toHaveLength(1)

    const $page2 = cheerio.load(page2.payload)
    expect($page2('input[name="caseIds"]')).toHaveLength(5)
    expect(
      $page2(
        'form[action="/cases/unassign?type=direct-producers&tab=assigned-to-me&page=2"] button[type="submit"]'
      )
    ).toHaveLength(1)
    expect(page2.payload).toContain('Producer 005 Ltd')
    expect(page2.payload).toContain('Producer 001 Ltd')
    expect(page2.payload).not.toContain('Producer 025 Ltd')
  })
})
