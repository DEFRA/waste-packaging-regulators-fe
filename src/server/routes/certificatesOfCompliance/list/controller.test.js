import { randomUUID } from 'node:crypto'

import { config } from '#config/config.js'
import { statusCodes } from '#server/common/constants/status-codes.js'
import { givenCases, makeCaseRecord } from '#test-helpers/cases-list.js'
import { translate } from '#server/common/helpers/i18n/translate.js'
import * as getSessionUserModule from '#server/common/helpers/get-session-user.js'
import { load } from 'cheerio'
import { vi } from 'vitest'
import * as listService from './list.service.js'
import * as searchService from './search.service.js'
import { ApiError } from '#services/apiBaseClient/api-error.js'
import { AccountApiService } from '#services/account-api.service.js'
import { getDefaultSortColumn, parseSearchTerm } from './controller.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import {
  obligationPresets,
  materialRow
} from '#test-helpers/msw/obligations.js'
import { emptyTabMessages, NOT_APPLICABLE } from '../common/constants.js'

// A small compliance world the value-asserting tests declare for themselves, so
// the counts, rows and percentages they check trace back to this input rather
// than a shared fixture. Behavioural tests (navigation, sorting mechanics,
// validation) below don't apply a scenario and run against the default mock.
const LIST_ORGS = [
  {
    name: 'Aldbury Producers Ltd',
    reference: '100001',
    status: 'pending',
    obligations: [materialRow('Aluminium', 100, 97, 'NotMet')] // 97% coverage
  },
  {
    name: 'Braemar Producers Ltd',
    reference: '100002',
    status: 'pending',
    obligations: obligationPresets.allMet
  },
  {
    name: 'Cedar Producers Ltd',
    reference: '100003',
    status: 'accepted',
    obligations: obligationPresets.allMet
  },
  {
    name: 'Dover Producers Ltd',
    reference: '100004',
    status: 'not-submitted',
    obligations: [materialRow('Aluminium', 100, 92, 'NotMet')] // 92% coverage
  },
  {
    name: 'Elgin Producers Ltd',
    reference: '100005',
    status: 'not-submitted',
    obligations: obligationPresets.allNoData
  },
  {
    name: 'Foxton Compliance Operators',
    type: 'compliance-scheme',
    reference: '200001',
    status: 'pending',
    obligations: obligationPresets.allMet,
    regulation43: false
  },
  {
    name: 'Girvan Compliance Operators',
    type: 'compliance-scheme',
    reference: '200002',
    status: 'accepted',
    obligations: obligationPresets.allMet,
    regulation43: true
  },
  {
    name: 'Harlow Compliance Operators',
    type: 'compliance-scheme',
    reference: '200003',
    status: 'not-submitted',
    obligations: obligationPresets.allMet
  }
]

describe('#certificatesOfComplianceController', () => {
  const app = setupRegulatorsApp()

  const inject = (url) => app.get(url)

  test('Should return 200 for default request', async () => {
    const { statusCode } = await inject('/certificates-of-compliance')

    expect(statusCode).toBe(statusCodes.ok)
  })

  test('Should render the page heading', async () => {
    const { result } = await inject('/certificates-of-compliance')

    expect(result).toEqual(
      expect.stringContaining('View certificates and statements of compliance')
    )
  })

  test('Should render the compliance year from the summary', async () => {
    const { result } = await inject('/certificates-of-compliance')

    expect(result).toEqual(expect.stringContaining('2026 relevant year'))
  })

  describe('Organisation type navigation', () => {
    test('Should default to direct-producers as the active nav item', async () => {
      const { result } = await inject('/certificates-of-compliance')
      const $ = load(result)

      const activeLink = $('.moj-sub-navigation__link[aria-current="page"]')
      expect(activeLink).toHaveLength(1)
      expect(activeLink.text().trim()).toBe('Direct producers')
    })

    test('Should set direct-producers as the active nav item when type=direct-producers', async () => {
      const { result, statusCode } = await inject(
        '/certificates-of-compliance?type=direct-producers'
      )
      const $ = load(result)

      expect(statusCode).toBe(statusCodes.ok)
      const activeLink = $('.moj-sub-navigation__link[aria-current="page"]')
      expect(activeLink).toHaveLength(1)
      expect(activeLink.text().trim()).toBe('Direct producers')
    })

    test('Should set compliance-schemes as the active nav item when type=compliance-schemes', async () => {
      const { result, statusCode } = await inject(
        '/certificates-of-compliance?type=compliance-schemes'
      )
      const $ = load(result)

      expect(statusCode).toBe(statusCodes.ok)
      const activeLink = $('.moj-sub-navigation__link[aria-current="page"]')
      expect(activeLink).toHaveLength(1)
      expect(activeLink.text().trim()).toBe('Compliance schemes')
    })

    test('Should preserve the active tab when switching organisation type', async () => {
      const { result } = await inject(
        '/certificates-of-compliance?type=direct-producers&tab=accepted'
      )

      expect(result).toMatch(/type=direct-producers(?:&amp;|&)tab=accepted/)
    })

    test('Should include the current tab in the non-active organisation type nav link', async () => {
      const { result } = await inject(
        '/certificates-of-compliance?type=compliance-schemes&tab=accepted'
      )

      expect(result).toMatch(/type=direct-producers(?:&amp;|&)tab=accepted/)
    })
  })

  describe('Tab counts', () => {
    test('Should show the pending count from mock data in the tab label', async () => {
      const scenario = app.given(LIST_ORGS)
      const { result } = await inject('/certificates-of-compliance')

      expect(result).toEqual(
        expect.stringContaining(
          `Pending (${scenario.rowsFor('DirectProducer', 'pending').length})`
        )
      )
    })

    test('Should show the accepted count from mock data in the tab label', async () => {
      const scenario = app.given(LIST_ORGS)
      const { result } = await inject('/certificates-of-compliance')

      expect(result).toEqual(
        expect.stringContaining(
          `Accepted (${scenario.rowsFor('DirectProducer', 'accepted').length})`
        )
      )
    })

    test('Should show the not submitted count from mock data in the tab label', async () => {
      const scenario = app.given(LIST_ORGS)
      const { result } = await inject('/certificates-of-compliance')

      expect(result).toEqual(
        expect.stringContaining(
          `Not submitted (${scenario.rowsFor('DirectProducer', 'not-submitted').length})`
        )
      )
    })

    test.each([
      ['pending', 'Pending'],
      ['accepted', 'Accepted'],
      ['not-submitted', 'Not submitted']
    ])(
      'Should mark only the %s tab as selected and current',
      async (tab, expectedLabelPrefix) => {
        const { result } = await inject(
          `/certificates-of-compliance?tab=${tab}`
        )
        const $ = load(result)

        const selectedItems = $('.govuk-tabs__list-item--selected')
        expect(selectedItems).toHaveLength(1)
        expect(selectedItems.text().trim()).toContain(expectedLabelPrefix)

        const currentTabs = $('.govuk-tabs__tab[aria-current="page"]')
        expect(currentTabs).toHaveLength(1)
        expect(currentTabs.text()).toContain(expectedLabelPrefix)
      }
    )
  })

  describe('Tab content', () => {
    test('Should render pending items in the pending tab by default', async () => {
      const scenario = app.given(LIST_ORGS)
      const rows = scenario.rowsFor('DirectProducer', 'pending')
      const { result } = await inject('/certificates-of-compliance')

      expect(result).toEqual(
        expect.stringContaining(`<strong>${rows.length}</strong>`)
      )
      expect(result).toEqual(expect.stringContaining('pending submissions'))
      rows.forEach(({ organisationName, id }) => {
        expect(result).toEqual(expect.stringContaining(organisationName))
        expect(result).toEqual(expect.stringContaining(id))
      })
    })

    test('Should render accepted items in the accepted tab', async () => {
      const scenario = app.given(LIST_ORGS)
      const rows = scenario.rowsFor('DirectProducer', 'accepted')
      const { result, statusCode } = await inject(
        '/certificates-of-compliance?tab=accepted'
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining(`<strong>${rows.length}</strong>`)
      )
      expect(result).toEqual(expect.stringContaining('accepted submissions'))
      rows.forEach(({ organisationName, id }) => {
        expect(result).toEqual(expect.stringContaining(organisationName))
        expect(result).toEqual(expect.stringContaining(id))
      })
    })

    test('Should render not submitted items in the not submitted tab', async () => {
      const scenario = app.given(LIST_ORGS)
      const rows = scenario.rowsFor('DirectProducer', 'not-submitted')
      const { result, statusCode } = await inject(
        '/certificates-of-compliance?tab=not-submitted'
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining(`<strong>${rows.length}</strong>`)
      )
      expect(result).toEqual(expect.stringContaining('not submitted'))
      rows.forEach(({ organisationName, organisationReferenceNumber }) => {
        expect(result).toEqual(expect.stringContaining(organisationName))
        expect(result).toEqual(
          expect.stringContaining(organisationReferenceNumber)
        )
      })
    })

    test('Should not render other tab panels when a specific tab is active', async () => {
      const { result } = await inject(
        '/certificates-of-compliance?tab=accepted'
      )

      expect(result).not.toEqual(expect.stringContaining('pending submissions'))
      expect(result).not.toEqual(expect.stringContaining('not submitted'))
    })

    test('Should not show the Date submitted column on the not-submitted tab', async () => {
      const { result } = await inject(
        '/certificates-of-compliance?tab=not-submitted'
      )

      expect(result).not.toEqual(expect.stringContaining('Date submitted'))
    })

    test('Should show the Date submitted column on the pending tab', async () => {
      const { result } = await inject('/certificates-of-compliance?tab=pending')

      expect(result).toEqual(expect.stringContaining('Date submitted'))
    })
  })

  describe('Regulation 43 and Percentage met columns', () => {
    test.each(['accepted', 'pending', 'not-submitted'])(
      'Should show Regulation 43 and not Percentage met on the %s tab for compliance-schemes',
      async (tab) => {
        const { result } = await inject(
          `/certificates-of-compliance?type=compliance-schemes&tab=${tab}`
        )

        expect(result).toEqual(expect.stringContaining('Regulation 43'))
        expect(result).not.toEqual(expect.stringContaining('Percentage met'))
      }
    )

    test.each(['accepted', 'pending', 'not-submitted'])(
      'Should show Percentage met and not Regulation 43 on the %s tab for direct-producers',
      async (tab) => {
        const { result } = await inject(
          `/certificates-of-compliance?type=direct-producers&tab=${tab}`
        )

        expect(result).toEqual(expect.stringContaining('Percentage met'))
        expect(result).not.toEqual(expect.stringContaining('Regulation 43'))
      }
    )

    test('Should render Percentage met for direct-producer pending items', async () => {
      const scenario = app.given(LIST_ORGS)
      // Aldbury is declared with 97 accepted of 100 obligated → 97%.
      const item = scenario
        .rowsFor('DirectProducer', 'pending')
        .find((entry) => entry.obligationCoveragePercentage === 97)
      const { result } = await inject(
        '/certificates-of-compliance?type=direct-producers&tab=pending'
      )

      expect(result).toEqual(expect.stringContaining(item.organisationName))
      expect(result).toEqual(expect.stringContaining('97%'))
    })

    test('Should render Percentage met for direct-producer not-submitted items', async () => {
      const scenario = app.given(LIST_ORGS)
      const item = scenario
        .rowsFor('DirectProducer', 'not-submitted')
        .find((entry) => entry.obligationCoveragePercentage === 92)
      const { result } = await inject(
        '/certificates-of-compliance?type=direct-producers&tab=not-submitted'
      )

      expect(result).toEqual(expect.stringContaining(item.organisationName))
      expect(result).toEqual(expect.stringContaining('92%'))
    })

    test('Should render Compliant tag for items where regulation43Met is true', async () => {
      const scenario = app.given(LIST_ORGS)
      const trueItem = scenario
        .rowsFor('ComplianceScheme', 'accepted')
        .find((item) => item.regulation43Met === true)
      const { result } = await inject(
        '/certificates-of-compliance?type=compliance-schemes&tab=accepted'
      )

      expect(result).toEqual(expect.stringContaining(trueItem.organisationName))
      expect(result).toEqual(expect.stringContaining('Compliant'))
    })

    test('Should render Not compliant tag for items where regulation43Met is false', async () => {
      const scenario = app.given(LIST_ORGS)
      const falseItem = scenario
        .rowsFor('ComplianceScheme', 'pending')
        .find((item) => item.regulation43Met === false)
      const { result } = await inject(
        '/certificates-of-compliance?type=compliance-schemes&tab=pending'
      )

      expect(result).toEqual(
        expect.stringContaining(falseItem.organisationName)
      )
      expect(result).toEqual(expect.stringContaining('Not compliant'))
    })
  })

  describe('Sorting', () => {
    test.each([
      { type: 'direct-producers', tab: 'pending' },
      {
        type: 'direct-producers',
        tab: 'pending',
        column: 'PercentageMet',
        direction: 'asc'
      },
      {
        type: 'direct-producers',
        tab: 'pending',
        column: 'RecyclingObligations',
        direction: 'asc'
      },
      {
        type: 'direct-producers',
        tab: 'pending',
        column: 'DateSubmitted',
        direction: 'asc'
      },
      {
        type: 'direct-producers',
        tab: 'pending',
        column: 'PercentageMet',
        direction: 'desc'
      },
      {
        type: 'direct-producers',
        tab: 'pending',
        column: 'RecyclingObligations',
        direction: 'desc'
      },
      {
        type: 'direct-producers',
        tab: 'pending',
        column: 'DateSubmitted',
        direction: 'desc'
      },
      { type: 'direct-producers', tab: 'accepted' },
      {
        type: 'direct-producers',
        tab: 'accepted',
        column: 'PercentageMet',
        direction: 'asc'
      },
      {
        type: 'direct-producers',
        tab: 'accepted',
        column: 'RecyclingObligations',
        direction: 'asc'
      },
      {
        type: 'direct-producers',
        tab: 'accepted',
        column: 'DateSubmitted',
        direction: 'asc'
      },
      {
        type: 'direct-producers',
        tab: 'accepted',
        column: 'PercentageMet',
        direction: 'desc'
      },
      {
        type: 'direct-producers',
        tab: 'accepted',
        column: 'RecyclingObligations',
        direction: 'desc'
      },
      {
        type: 'direct-producers',
        tab: 'accepted',
        column: 'DateSubmitted',
        direction: 'desc'
      },
      { type: 'direct-producers', tab: 'not-submitted' },
      {
        type: 'direct-producers',
        tab: 'not-submitted',
        column: 'PercentageMet',
        direction: 'desc'
      },
      {
        type: 'direct-producers',
        tab: 'not-submitted',
        column: 'RecyclingObligations',
        direction: 'desc'
      },
      {
        type: 'direct-producers',
        tab: 'not-submitted',
        column: 'PercentageMet',
        direction: 'asc'
      },
      {
        type: 'direct-producers',
        tab: 'not-submitted',
        column: 'RecyclingObligations',
        direction: 'asc'
      },
      { type: 'compliance-schemes', tab: 'pending' },
      {
        type: 'compliance-schemes',
        tab: 'pending',
        column: 'Regulation43',
        direction: 'asc'
      },
      {
        type: 'compliance-schemes',
        tab: 'pending',
        column: 'RecyclingObligations',
        direction: 'asc'
      },
      {
        type: 'compliance-schemes',
        tab: 'pending',
        column: 'DateSubmitted',
        direction: 'asc'
      },
      {
        type: 'compliance-schemes',
        tab: 'pending',
        column: 'Regulation43',
        direction: 'desc'
      },
      {
        type: 'compliance-schemes',
        tab: 'pending',
        column: 'RecyclingObligations',
        direction: 'desc'
      },
      {
        type: 'compliance-schemes',
        tab: 'pending',
        column: 'DateSubmitted',
        direction: 'desc'
      },
      { type: 'compliance-schemes', tab: 'accepted' },
      {
        type: 'compliance-schemes',
        tab: 'accepted',
        column: 'Regulation43',
        direction: 'asc'
      },
      {
        type: 'compliance-schemes',
        tab: 'accepted',
        column: 'RecyclingObligations',
        direction: 'asc'
      },
      {
        type: 'compliance-schemes',
        tab: 'accepted',
        column: 'DateSubmitted',
        direction: 'asc'
      },
      {
        type: 'compliance-schemes',
        tab: 'accepted',
        column: 'Regulation43',
        direction: 'desc'
      },
      {
        type: 'compliance-schemes',
        tab: 'accepted',
        column: 'RecyclingObligations',
        direction: 'desc'
      },
      {
        type: 'compliance-schemes',
        tab: 'accepted',
        column: 'DateSubmitted',
        direction: 'desc'
      },
      { type: 'compliance-schemes', tab: 'not-submitted' },
      {
        type: 'compliance-schemes',
        tab: 'not-submitted',
        column: 'RecyclingObligations',
        direction: 'desc'
      },
      {
        type: 'compliance-schemes',
        tab: 'not-submitted',
        column: 'RecyclingObligations',
        direction: 'asc'
      }
    ])(
      'Should display sort $direction on column $column on the $type $tab tab',
      async ({ type, tab, column, direction }) => {
        let page = `/certificates-of-compliance?type=${type}&tab=${tab}`
        if (column) page += `&sort=${column}[${direction}]`

        const { result } = await inject(page)

        const defaultDirection =
          !column && (tab === 'pending' || tab === 'accepted') ? 'desc' : 'asc'
        const curDirection = direction || defaultDirection
        const nextDirection = curDirection === 'asc' ? 'desc' : 'asc'

        const $ = load(result)

        const activeSortAnchor = $('th[aria-sort$="ending"] a')

        let activeColumn = column
        if (!activeColumn) {
          if (tab === 'not-submitted') {
            activeColumn =
              type === 'direct-producers'
                ? 'PercentageMet'
                : 'RecyclingObligations'
          } else {
            activeColumn = 'DateSubmitted'
          }
        }

        expect(activeSortAnchor).toHaveLength(1)
        expect(activeSortAnchor.find('path')).toHaveLength(1)

        $('th a.govuk-link').each((_, el) => {
          const href = $(el).attr('href')
          const match = href.match(/sort=([^[&]+)\[(asc|desc)\]/)
          if (!match) return
          const [, col, dir] = match

          if (col === activeColumn) {
            expect(dir).toBe(nextDirection)
          } else {
            const expectedDefault = col === 'DateSubmitted' ? 'desc' : 'asc'
            expect(dir).toBe(expectedDefault)
          }
        })
      }
    )
  })

  describe('Search form', () => {
    test('Should render an empty search input when no search has been made', async () => {
      const { result } = await inject('/certificates-of-compliance')
      const $ = load(result)

      expect($('input#search')).toHaveLength(1)
      expect($('input#search').attr('value')).toBe('')
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test('Should carry the current type, tab, and sort as hidden inputs', async () => {
      const { result } = await inject(
        '/certificates-of-compliance?type=compliance-schemes&tab=accepted&sort=OrganisationName[asc]'
      )
      const $ = load(result)
      const form = $('form[action="/certificates-of-compliance"]')

      expect(form.find('input[name="type"]').attr('value')).toBe(
        'compliance-schemes'
      )
      expect(form.find('input[name="tab"]').attr('value')).toBe('accepted')
      expect(form.find('input[name="sort"]').attr('value')).toBe(
        'OrganisationName[asc]'
      )
      expect(form.find('input[name="lang"]')).toHaveLength(0)
    })

    test('Should carry lang=cy as a hidden input in Welsh mode', async () => {
      const { result } = await inject('/certificates-of-compliance?lang=cy')
      const $ = load(result)
      const form = $('search form')

      expect(form.attr('action')).toBe('/certificates-of-compliance?lang=cy')
      expect(form.find('input[name="lang"]').attr('value')).toBe('cy')
    })

    test('Should retain the entered term in the search input', async () => {
      const { statusCode, result } = await inject(
        '/certificates-of-compliance?search=zeina'
      )
      const $ = load(result)

      expect(statusCode).toBe(statusCodes.ok)
      expect($('input#search').attr('value')).toBe('zeina')
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test('Should trim surrounding whitespace from the entered term', async () => {
      const { result } = await inject(
        '/certificates-of-compliance?search=%20zeina%20'
      )
      const $ = load(result)

      expect($('input#search').attr('value')).toBe('zeina')
    })

    test.each(['', '%20%20'])(
      'Should show an error summary when Search is pressed with "%s"',
      async (value) => {
        const { statusCode, result } = await inject(
          `/certificates-of-compliance?search=${value}`
        )
        const $ = load(result)

        expect(statusCode).toBe(statusCodes.ok)
        expect($('.govuk-error-summary__title').text()).toContain(
          'There is a problem'
        )
        expect($('.govuk-error-summary a').text()).toContain(
          'Enter an organisation name or ID'
        )
        expect($('.govuk-error-summary a').attr('href')).toBe('#search')
        expect($('#search-error').text()).toContain(
          'Enter an organisation name or ID'
        )
        expect($('title').text()).toContain('Error:')
      }
    )

    test('Should still render the tabs and main table when the search is invalid', async () => {
      const { result } = await inject('/certificates-of-compliance?search=')

      expect(result).toEqual(expect.stringContaining('pending submissions'))
    })

    test.each(['a', 'ab', '%20a%20', '%20ab%20'])(
      'Should show a minimum length error summary when search term "%s" has fewer than 3 characters',
      async (value) => {
        const { statusCode, result } = await inject(
          `/certificates-of-compliance?search=${value}`
        )
        const $ = load(result)
        const expectedValue = decodeURIComponent(value).trim()

        expect(statusCode).toBe(statusCodes.ok)
        expect($('.govuk-error-summary__title').text()).toContain(
          'There is a problem'
        )
        expect($('.govuk-error-summary a').text()).toContain(
          'Enter at least 3 characters'
        )
        expect($('.govuk-error-summary a').attr('href')).toBe('#search')
        expect($('#search-error').text()).toContain(
          'Enter at least 3 characters'
        )
        expect($('input#search').attr('value')).toBe(expectedValue)
        expect($('title').text()).toContain('Error:')
        expect($('#search-results')).toHaveLength(0)
        expect(result).toEqual(expect.stringContaining('pending submissions'))
      }
    )

    test('Should show the Welsh minimum length error when search has fewer than 3 characters in Welsh', async () => {
      const { statusCode, result } = await inject(
        '/certificates-of-compliance?lang=cy&search=ab'
      )
      const $ = load(result)

      expect(statusCode).toBe(statusCodes.ok)
      expect($('.govuk-error-summary a').text()).toContain(
        'Rhowch o leiaf 3 nod'
      )
      expect($('#search-error').text()).toContain('Rhowch o leiaf 3 nod')
      expect($('input#search').attr('value')).toBe('ab')
    })

    describe('parseSearchTerm', () => {
      test('returns empty term and null errors when rawSearch is undefined', () => {
        expect(parseSearchTerm(undefined)).toEqual({
          searchTerm: '',
          errors: null
        })
      })

      test('returns error when rawSearch is empty or whitespace', () => {
        expect(parseSearchTerm('')).toEqual({
          searchTerm: '',
          errors: {
            summary: [
              { text: 'Enter an organisation name or ID', href: '#search' }
            ],
            search: { text: 'Enter an organisation name or ID' }
          }
        })
        expect(parseSearchTerm('   ')).toEqual({
          searchTerm: '',
          errors: {
            summary: [
              { text: 'Enter an organisation name or ID', href: '#search' }
            ],
            search: { text: 'Enter an organisation name or ID' }
          }
        })
      })

      test('returns minLength error and retains searchTerm when fewer than 3 characters', () => {
        expect(parseSearchTerm('ab')).toEqual({
          searchTerm: 'ab',
          errors: {
            summary: [{ text: 'Enter at least 3 characters', href: '#search' }],
            search: { text: 'Enter at least 3 characters' }
          }
        })
        expect(parseSearchTerm('  a  ')).toEqual({
          searchTerm: 'a',
          errors: {
            summary: [{ text: 'Enter at least 3 characters', href: '#search' }],
            search: { text: 'Enter at least 3 characters' }
          }
        })
      })

      test('returns Welsh minLength error when locale is cy', () => {
        expect(parseSearchTerm('ab', 'cy')).toEqual({
          searchTerm: 'ab',
          errors: {
            summary: [{ text: 'Rhowch o leiaf 3 nod', href: '#search' }],
            search: { text: 'Rhowch o leiaf 3 nod' }
          }
        })
      })

      test('does not reject search terms containing HTML, script tags, or special characters', () => {
        expect(parseSearchTerm('<script>alert(1);</script>')).toEqual({
          searchTerm: '<script>alert(1);</script>',
          errors: null
        })
        expect(parseSearchTerm('<img src=x onerror=alert(1)>')).toEqual({
          searchTerm: '<img src=x onerror=alert(1)>',
          errors: null
        })
        expect(parseSearchTerm('javascript:alert(1)')).toEqual({
          searchTerm: 'javascript:alert(1)',
          errors: null
        })
      })

      test('returns trimmed searchTerm and null errors when 3 or more characters', () => {
        expect(parseSearchTerm('abc')).toEqual({
          searchTerm: 'abc',
          errors: null
        })
        expect(parseSearchTerm('  Acme Corp  ')).toEqual({
          searchTerm: 'Acme Corp',
          errors: null
        })
      })
    })
  })

  describe('Search results', () => {
    let pendingItem
    let acceptedItem
    let schemeItem

    beforeEach(() => {
      const scenario = app.given(LIST_ORGS)
      pendingItem = scenario.rowsFor('DirectProducer', 'pending')[0]
      acceptedItem = scenario.rowsFor('DirectProducer', 'accepted')[0]
      schemeItem = scenario.rowsFor('ComplianceScheme', 'pending')[0]
    })

    const searchFor = (term, type = 'direct-producers') =>
      inject(
        `/certificates-of-compliance?type=${type}&search=${encodeURIComponent(term)}`
      )

    test('Should show the result count with the search term and a Clear search link', async () => {
      const { result } = await searchFor(pendingItem.organisationName)
      const $ = load(result)

      expect($('body').text()).toContain('1 result for')
      expect($('body').text()).toContain(pendingItem.organisationName)
      expect($('a:contains("Clear search")').attr('href')).toBe(
        '/certificates-of-compliance?type=direct-producers&tab=pending'
      )
    })

    test('Should render the results table above the service navigation', async () => {
      const { result } = await searchFor(pendingItem.organisationName)

      expect(result.indexOf('Submission status')).toBeLessThan(
        result.indexOf('aria-label="Filter by producer type"')
      )
    })

    test('Should render a row linking to the submission', async () => {
      const { result } = await searchFor(pendingItem.organisationName)
      const $ = load(result)
      // The same organisation also appears in the main table below, so scope to
      // the results table.
      const link = $('table')
        .first()
        .find(
          `a[href="/certificates-of-compliance/${pendingItem.organisationId}/certificate/${pendingItem.id}?type=direct-producers&tab=pending"]`
        )

      expect(link.text().trim()).toBe(pendingItem.organisationName)
    })

    test('Should show the Pending tag for a submitted declaration', async () => {
      const { result } = await searchFor(pendingItem.organisationName)

      expect(result).toEqual(
        expect.stringContaining(
          '<strong class="govuk-tag govuk-tag--blue">Pending</strong>'
        )
      )
    })

    test('Should show the Accepted tag for an accepted declaration', async () => {
      const { result } = await searchFor(acceptedItem.organisationName)

      expect(result).toEqual(
        expect.stringContaining(
          '<strong class="govuk-tag govuk-tag--green">Accepted</strong>'
        )
      )
    })

    test('Should match on organisation ID', async () => {
      const { result } = await searchFor(
        acceptedItem.organisationReferenceNumber
      )

      expect(result).toEqual(
        expect.stringContaining(acceptedItem.organisationName)
      )
    })

    // A cancelled declaration belongs to no tab, so search is the only place it
    // is visible. A producer that cancelled one submission and made another
    // gets a row for each, rather than being collapsed to one row per
    // organisation.
    describe('An organisation with more than one submission', () => {
      const MULTI = [
        {
          name: 'Marlow Producers Ltd',
          organisationId: 'org-marlow',
          reference: '100910',
          status: 'cancelled',
          dateSubmitted: '2027-01-05'
        },
        {
          name: 'Marlow Producers Ltd',
          organisationId: 'org-marlow',
          reference: '100910',
          status: 'pending',
          dateSubmitted: '2027-01-20'
        }
      ]

      test('Should return a row per submission, newest first', async () => {
        app.given(MULTI)
        const { result } = await searchFor('Marlow Producers Ltd')
        const $ = load(result)
        const rows = $('table').first().find('tbody tr')

        expect($('body').text()).toContain('2 results for')
        expect(rows).toHaveLength(2)
        expect(rows.eq(0).text()).toContain('Pending')
        expect(rows.eq(1).text()).toContain('Cancelled')
      })

      test('Should link each row to its own submission', async () => {
        app.given(MULTI)
        const { result } = await searchFor('Marlow Producers Ltd')
        const $ = load(result)
        const hrefs = $('table')
          .first()
          .find('tbody tr a')
          .map((_, el) => $(el).attr('href'))
          .get()

        expect(hrefs).toHaveLength(2)
        expect(new Set(hrefs).size).toBe(2)
      })

      // Yellow rather than grey, matching the detail page: grey is Not submitted,
      // which now appears in this same table.
      test('Should show the Cancelled tag in yellow', async () => {
        app.given(MULTI)
        const { result } = await searchFor('Marlow Producers Ltd')

        expect(result).toEqual(
          expect.stringContaining(
            '<strong class="govuk-tag govuk-tag--yellow">Cancelled</strong>'
          )
        )
      })

      // A superseded submission keeps a status of its own, and no tab lists it,
      // so search is the only place it surfaces. Filtering by the tab a record
      // sits in instead of by its status silently dropped the accepted row here.
      const WITH_SUPERSEDED = [
        {
          name: 'Ashwell Producers Ltd',
          organisationId: 'org-ashwell',
          reference: '100911',
          status: 'accepted',
          listed: false,
          dateSubmitted: '2026-02-13'
        },
        {
          name: 'Ashwell Producers Ltd',
          organisationId: 'org-ashwell',
          reference: '100911',
          status: 'cancelled',
          dateSubmitted: '2026-05-22'
        },
        {
          name: 'Ashwell Producers Ltd',
          organisationId: 'org-ashwell',
          reference: '100911',
          status: 'pending',
          dateSubmitted: '2027-01-31'
        }
      ]

      test('Should include a superseded accepted submission', async () => {
        app.given(WITH_SUPERSEDED)
        const { result } = await searchFor('Ashwell Producers Ltd')
        const $ = load(result)
        const rows = $('table').first().find('tbody tr')

        expect($('body').text()).toContain('3 results for')
        expect(rows).toHaveLength(3)
        expect(rows.eq(0).text()).toContain('Pending')
        expect(rows.eq(1).text()).toContain('Cancelled')
        expect(rows.eq(2).text()).toContain('Accepted')
      })

      // The same producer as the regulator meets it: one live submission, and the
      // earlier ones behind the detail page's current-year history. Those history
      // declarations carry only a created timestamp, so they sort on that.
      test('Should return a row per submission for a producer with history', async () => {
        app.given([
          {
            name: 'Ashwell Producers Ltd',
            status: 'pending',
            dateSubmitted: '2027-01-31',
            history: [
              { status: 'accepted', at: '2026-02-13T09:42:00Z' },
              { status: 'cancelled', at: '2026-05-22T14:18:00Z' }
            ]
          }
        ])
        const { result } = await searchFor('Ashwell Producers Ltd')
        const $ = load(result)
        const rows = $('table').first().find('tbody tr')

        expect($('body').text()).toContain('3 results for')
        expect(rows.eq(0).text()).toContain('Pending')
        expect(rows.eq(1).text()).toContain('Cancelled')
        expect(rows.eq(2).text()).toContain('Accepted')
      })
    })

    test('Should show Percentage met and no Date submitted for direct producers', async () => {
      const { result } = await searchFor(pendingItem.organisationName)
      const $ = load(result)
      const headers = $('table')
        .first()
        .find('thead th')
        .map((_, el) => $(el).text().trim())
        .get()

      expect(headers).toEqual([
        'Organisation name',
        'Organisation ID',
        'Submission status',
        'Recycling obligations',
        'Percentage met'
      ])
    })

    test('Should show Regulation 43 and no Date submitted for compliance schemes', async () => {
      const { result } = await searchFor(
        schemeItem.organisationName,
        'compliance-schemes'
      )
      const $ = load(result)
      const headers = $('table')
        .first()
        .find('thead th')
        .map((_, el) => $(el).text().trim())
        .get()

      expect(headers).toEqual([
        'Organisation name',
        'Organisation ID',
        'Submission status',
        'Recycling obligations',
        'Regulation 43'
      ])
    })

    test('Should show guidance and no results table for a term matching nothing', async () => {
      const { result } = await searchFor('zzzznomatchzzzz')
      const $ = load(result)

      expect($('body').text()).toContain('0 results for')
      expect($('body').text()).toContain(
        'Check the spelling, or search for part of the organisation name or ID'
      )
      expect(
        $('table').first().find('th:contains("Submission status")')
      ).toHaveLength(0)
    })

    test('Should not render the results table when no search has been made', async () => {
      const { result } = await inject('/certificates-of-compliance')
      const $ = load(result)

      expect($('.govuk-service-navigation__service-name a').attr('href')).toBe(
        '/dashboard'
      )
      expect($('body').text()).not.toContain('result for')
      expect($('a:contains("Clear search")')).toHaveLength(0)
    })

    test('Should retain Welsh locale when searching', async () => {
      const { result } = await inject(
        `/certificates-of-compliance?lang=cy&type=direct-producers&search=${encodeURIComponent(pendingItem.organisationName)}`
      )
      const $ = load(result)

      expect($('html').attr('lang')).toBe('cy')
      expect($('.govuk-service-navigation__service-name a').attr('href')).toBe(
        '/dashboard?lang=cy'
      )
      expect($('input[name="lang"]').attr('value')).toBe('cy')
      expect(
        $(
          `a:contains("${translate('cy', 'certificatesOfCompliance.list.searchResults.clearSearch')}")`
        ).attr('href')
      ).toBe(
        '/certificates-of-compliance?type=direct-producers&tab=pending&lang=cy'
      )
      expect(
        $('table')
          .first()
          .find(
            `a[href="/certificates-of-compliance/${pendingItem.organisationId}/certificate/${pendingItem.id}?type=direct-producers&tab=pending&lang=cy"]`
          )
      ).toHaveLength(1)
    })

    test('Should format DateSubmitted with Welsh locale', async () => {
      // Aldbury Producers Ltd is a pending org. In the list, DateSubmitted is shown.
      const { result } = await inject(
        '/certificates-of-compliance?lang=cy&type=direct-producers&tab=pending'
      )
      const $ = load(result)

      const tableRows = $('table.govuk-table tbody tr')
      // Find the row for Aldbury Producers Ltd
      const aldburyRow = tableRows.filter((i, el) =>
        $(el).text().includes('Aldbury Producers Ltd')
      )

      // Get the last cell (DateSubmitted)
      const dateText = aldburyRow.find('td').last().text().trim()

      expect(dateText).toBe('15 Ionawr 2027')
    })

    test('Should format DateSubmitted with English locale', async () => {
      // Aldbury Producers Ltd is a pending org. In the list, DateSubmitted is shown.
      const { result } = await inject(
        '/certificates-of-compliance?type=direct-producers&tab=pending'
      )
      const $ = load(result)

      const tableRows = $('table.govuk-table tbody tr')
      // Find the row for Aldbury Producers Ltd
      const aldburyRow = tableRows.filter((i, el) =>
        $(el).text().includes('Aldbury Producers Ltd')
      )

      // Get the last cell (DateSubmitted)
      const dateText = aldburyRow.find('td').last().text().trim()

      expect(dateText).toBe('15 January 2027')
    })

    // "Not submitted" is not a declaration status, so these rows come from the
    // unsubmitted endpoint rather than the declaration search. They are the only
    // way search can surface an organisation that still owes a submission.
    describe('Not submitted organisations', () => {
      const NEVER_SUBMITTED = [
        {
          name: 'Zeina Foods Limited',
          organisationId: 'org-zeina',
          reference: '100245',
          status: 'not-submitted'
        }
      ]

      test('Should return a Not submitted organisation for a partial lower-case term', async () => {
        app.given(NEVER_SUBMITTED)
        const { result } = await searchFor('zei')
        const $ = load(result)
        const rows = $('table').first().find('tbody tr')

        expect($('body').text()).toContain('1 result for')
        expect(rows).toHaveLength(1)
        expect(rows.eq(0).text()).toContain('Zeina Foods Limited')
        expect(rows.eq(0).text()).toContain('Not submitted')
      })

      test('Should match a Not submitted organisation on its organisation ID', async () => {
        app.given(NEVER_SUBMITTED)
        const { result } = await searchFor('10024')

        expect(result).toEqual(expect.stringContaining('Zeina Foods Limited'))
      })

      test('Should show the Not submitted tag in grey', async () => {
        app.given(NEVER_SUBMITTED)
        const { result } = await searchFor('zeina')

        expect(result).toEqual(
          expect.stringContaining(
            '<strong class="govuk-tag govuk-tag--grey">Not submitted</strong>'
          )
        )
      })

      // There is no declaration to link to, so the row points at the
      // organisation itself, the way the not-submitted tab does.
      test('Should link a Not submitted row to the organisation detail page', async () => {
        const scenario = app.given(NEVER_SUBMITTED)
        const org = scenario.byName('Zeina Foods Limited')
        const { result } = await searchFor('zeina')
        const $ = load(result)

        const link = $('table')
          .first()
          .find(
            `a[href="/certificates-of-compliance/${org.organisationId}?obligationYear=2026&type=direct-producers&tab=pending"]`
          )

        expect(link.text().trim()).toBe('Zeina Foods Limited')
      })

      test('Should show No data where an unsubmitted organisation has no calculated obligations', async () => {
        app.given([
          {
            name: 'Uncalculated Producers Ltd',
            organisationId: 'org-uncalculated',
            reference: '100811',
            status: 'not-submitted',
            obligations: []
          }
        ])
        const { result } = await searchFor('Uncalculated')
        const $ = load(result)

        expect($('table').first().find('tbody tr').eq(0).text()).toContain(
          'No data'
        )
      })

      // A cancelled-only organisation reaches both endpoints: it holds no live
      // declaration, and its cancelled one matched the term. Its current state
      // leads and the history sits below it.
      describe('An organisation whose only submission was cancelled', () => {
        const CANCELLED_ONLY = [
          {
            name: 'Cancelled Only Ltd',
            organisationId: 'org-cancelled-only',
            reference: '100910',
            status: 'cancelled',
            dateSubmitted: '2027-01-05'
          }
        ]

        test('Should show a Not submitted row above the Cancelled row', async () => {
          app.given(CANCELLED_ONLY)
          const { result } = await searchFor('Cancelled Only Ltd')
          const $ = load(result)
          const rows = $('table').first().find('tbody tr')

          expect($('body').text()).toContain('2 results for')
          expect(rows).toHaveLength(2)
          expect(rows.eq(0).text()).toContain('Not submitted')
          expect(rows.eq(1).text()).toContain('Cancelled')
        })

        test('Should link the two rows to the organisation and to its declaration', async () => {
          const scenario = app.given(CANCELLED_ONLY)
          const org = scenario.byName('Cancelled Only Ltd')
          const { result } = await searchFor('Cancelled Only Ltd')
          const $ = load(result)
          const hrefs = $('table')
            .first()
            .find('tbody tr a')
            .map((_, el) => $(el).attr('href'))
            .get()

          expect(hrefs).toEqual([
            `/certificates-of-compliance/${org.organisationId}?obligationYear=2026&type=direct-producers&tab=pending`,
            `/certificates-of-compliance/${org.organisationId}/certificate/${org.declarationId}?type=direct-producers&tab=pending`
          ])
        })
      })

      test('Should keep an organisation rows together with its current row leading', async () => {
        app.given([
          {
            name: 'Grouped Recent Ltd',
            organisationId: 'org-recent',
            reference: '100701',
            status: 'pending',
            dateSubmitted: '2027-03-05'
          },
          {
            name: 'Grouped Cancelled Ltd',
            organisationId: 'org-grouped-cancelled',
            reference: '100702',
            status: 'cancelled',
            dateSubmitted: '2027-02-01'
          },
          {
            name: 'Grouped Never Ltd',
            organisationId: 'org-grouped-never',
            reference: '100703',
            status: 'not-submitted'
          }
        ])
        const { result } = await searchFor('Grouped')
        const $ = load(result)
        const rows = $('table')
          .first()
          .find('tbody tr')
          .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
          .get()

        expect(rows).toHaveLength(4)
        expect(rows[0]).toContain('Grouped Recent Ltd')
        expect(rows[0]).toContain('Pending')
        // The cancelled-only organisation keeps both of its rows adjacent.
        expect(rows[1]).toContain('Grouped Cancelled Ltd')
        expect(rows[1]).toContain('Not submitted')
        expect(rows[2]).toContain('Grouped Cancelled Ltd')
        expect(rows[2]).toContain('Cancelled')
        // Nothing dates the never-submitted organisation, so it tails the list.
        expect(rows[3]).toContain('Grouped Never Ltd')
        expect(rows[3]).toContain('Not submitted')
      })

      test('Should count Not submitted rows in the result total', async () => {
        app.given([
          {
            name: 'Counted Pending Ltd',
            organisationId: 'org-counted-pending',
            reference: '100801',
            status: 'pending'
          },
          {
            name: 'Counted Never Ltd',
            organisationId: 'org-counted-never',
            reference: '100802',
            status: 'not-submitted'
          }
        ])
        const { result } = await searchFor('Counted')

        expect(load(result)('body').text()).toContain('2 results for')
      })

      // The unsubmitted endpoint owns the membership rule — an organisation with
      // a live submission is simply not in its result set, and the frontend adds
      // no suppression of its own.
      test('Should not show a Not submitted row for an organisation with a live submission', async () => {
        app.given([
          {
            name: 'Resubmitted Ltd',
            organisationId: 'org-resubmitted',
            reference: '100905',
            status: 'pending',
            dateSubmitted: '2027-02-20',
            history: [{ status: 'cancelled', dateSubmitted: '2027-01-02' }]
          }
        ])
        const { result } = await searchFor('Resubmitted Ltd')
        const $ = load(result)

        expect($('table').first().text()).not.toContain('Not submitted')
      })

      test('Should show Not submitted rows for compliance schemes with the Regulation 43 column', async () => {
        app.given([
          {
            name: 'Scheme Never Submitted Ltd',
            organisationId: 'org-scheme-never',
            reference: '530001',
            type: 'compliance-scheme',
            status: 'not-submitted'
          }
        ])
        const { result } = await searchFor('Scheme Never', 'compliance-schemes')
        const $ = load(result)
        const headings = $('table')
          .first()
          .find('thead th')
          .map((_, el) => $(el).text().trim())
          .get()

        expect(headings).toEqual([
          'Organisation name',
          'Organisation ID',
          'Submission status',
          'Recycling obligations',
          'Regulation 43'
        ])
        expect($('table').first().text()).toContain('Not submitted')
      })

      test('Should retain Welsh locale on a Not submitted row link', async () => {
        const scenario = app.given(NEVER_SUBMITTED)
        const org = scenario.byName('Zeina Foods Limited')
        const { result } = await inject(
          '/certificates-of-compliance?lang=cy&type=direct-producers&search=zeina'
        )
        const $ = load(result)

        expect(
          $('table')
            .first()
            .find(
              `a[href="/certificates-of-compliance/${org.organisationId}?obligationYear=2026&type=direct-producers&tab=pending&lang=cy"]`
            )
        ).toHaveLength(1)
      })
    })

    describe('The result count label', () => {
      test('Should render the search term in bold', async () => {
        const { result } = await searchFor(pendingItem.organisationName)
        const $ = load(result)
        const label = $('#search-results p').first()

        expect(label.find('strong').text()).toBe(pendingItem.organisationName)
        expect(label.text()).toContain('1 result for "')
      })

      // The term is user input rendered beside literal markup, so it has to be
      // escaped rather than interpolated into the translated sentence.
      test.each([
        ['Acme & Sons', 'Acme &amp; Sons'],
        ['<img src=x onerror=alert(1)>', '&lt;img src=x onerror=alert(1)&gt;']
      ])(
        'Should escape a search term containing special characters: %s',
        async (term, expectedEscaped) => {
          const { result } = await searchFor(term)
          const $ = load(result)

          expect(result).not.toContain(term)
          expect(result).toContain(expectedEscaped)
          expect($('#search-results strong').first().text()).toBe(term)
          expect($('#search-results script')).toHaveLength(0)
          expect($('#search-results img')).toHaveLength(0)
        }
      )

      test('Should return 0 results as normal when search API returns 403 Forbidden', async () => {
        const apiError = new ApiError({
          message: 'Forbidden',
          status: 403
        })
        vi.spyOn(
          searchService,
          'getComplianceSearchResults'
        ).mockRejectedValueOnce(apiError)

        const { result, statusCode } = await searchFor(
          '<script>alert(1);</script>'
        )
        const $ = load(result)

        expect(statusCode).toBe(200)
        expect($('.govuk-error-summary')).toHaveLength(0)
        expect($('#search-error')).toHaveLength(0)
        expect($('#search').val()).toBe('<script>alert(1);</script>')
        expect($('#search-results')).toHaveLength(1)
        expect($('#search-results').text()).toContain('0 results for')
        expect($('#search-results').text()).toContain(
          'Check the spelling, or search for part of the organisation name or ID'
        )
      })

      test('Should return 0 results as normal in Welsh when search API returns 403 Forbidden and locale is cy', async () => {
        const apiError = new ApiError({
          message: 'Forbidden',
          status: 403
        })
        vi.spyOn(
          searchService,
          'getComplianceSearchResults'
        ).mockRejectedValueOnce(apiError)

        const { result, statusCode } = await inject(
          '/certificates-of-compliance?type=direct-producers&lang=cy&search=' +
            encodeURIComponent('<script>alert(1);</script>')
        )
        const $ = load(result)

        expect(statusCode).toBe(200)
        expect($('.govuk-error-summary')).toHaveLength(0)
        expect($('#search-error')).toHaveLength(0)
        expect($('#search').val()).toBe('<script>alert(1);</script>')
        expect($('#search-results')).toHaveLength(1)
        expect($('#search-results').text()).toContain('0 canlyniadau ar gyfer')
        expect($('#search-results').text()).toContain(
          'Gwiriwch y sillafu, neu chwiliwch am ran o enw neu ID y sefydliad'
        )
      })

      test('Should propagate 500 when search API fails with a non-403 ApiError', async () => {
        const apiError = new ApiError({
          message: 'Internal server error',
          status: statusCodes.internalServerError
        })
        vi.spyOn(
          searchService,
          'getComplianceSearchResults'
        ).mockRejectedValueOnce(apiError)

        const { statusCode } = await searchFor('ValidTerm')

        expect(statusCode).toBe(statusCodes.internalServerError)
      })

      test('Should propagate 503 Service Unavailable when search API fails with unavailable ApiError', async () => {
        const apiError = new ApiError({
          message: 'Service unavailable',
          status: statusCodes.serviceUnavailable
        })
        vi.spyOn(
          searchService,
          'getComplianceSearchResults'
        ).mockRejectedValueOnce(apiError)

        const { statusCode } = await searchFor('ValidTerm')

        expect(statusCode).toBe(statusCodes.serviceUnavailable)
      })

      test('Should propagate 500 when search API fails with a generic non-ApiError', async () => {
        vi.spyOn(
          searchService,
          'getComplianceSearchResults'
        ).mockRejectedValueOnce(new Error('Connection failure'))

        const { statusCode } = await searchFor('ValidTerm')

        expect(statusCode).toBe(statusCodes.internalServerError)
      })

      test('Should propagate error when view model service fails with ApiError', async () => {
        const apiError = new ApiError({
          message: 'Failed to load view model',
          status: statusCodes.internalServerError
        })
        vi.spyOn(
          listService,
          'getCertificatesOfComplianceViewModel'
        ).mockRejectedValueOnce(apiError)

        const { statusCode } = await inject('/certificates-of-compliance')

        expect(statusCode).toBe(statusCodes.internalServerError)
      })

      test('Should propagate error when view model service throws generic error', async () => {
        vi.spyOn(
          listService,
          'getCertificatesOfComplianceViewModel'
        ).mockRejectedValueOnce(new Error('Unexpected view model failure'))

        const { statusCode } = await inject('/certificates-of-compliance')

        expect(statusCode).toBe(statusCodes.internalServerError)
      })
    })

    test('Should wrap search results tables in moj-scrollable-pane', async () => {
      const { result } = await searchFor('Aldbury')
      const $ = load(result)
      const tables = $('table.govuk-table.v3-compact-table')
      expect(tables.length).toBeGreaterThan(0)

      tables.each((_, table) => {
        const parent = $(table).parent()
        expect(parent.hasClass('moj-scrollable-pane')).toBe(true)
        expect(parent.attr('role')).toBe('region')
        expect(parent.attr('tabindex')).toBe('0')
      })
    })
  })

  describe('Pagination', () => {
    test('Should include type and tab params in pagination links', async () => {
      const { result } = await inject(
        '/certificates-of-compliance?type=direct-producers&tab=pending&page=1'
      )

      expect(result).toMatch(
        /\/certificates-of-compliance\?type=direct-producers(?:&amp;|&)tab=pending/
      )
    })
  })

  describe('Empty tab state', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    test.each(['pending', 'accepted', 'not-submitted'])(
      'Should show the empty message and hide the table when the %s tab has no items',
      async (tab) => {
        const organisationType = 'direct-producers'
        const sortColumn = getDefaultSortColumn(tab, organisationType)

        vi.spyOn(
          listService,
          'getCertificatesOfComplianceViewModel'
        ).mockResolvedValue({
          heading: 'View certificates and statements of compliance',
          backlink: './',
          complianceYear: '2026',
          totalPending: 0,
          totalAccepted: 0,
          totalNotSubmitted: 0,
          organisationType,
          activeTab: tab,
          items: [],
          emptyTabMessage: emptyTabMessages[tab],
          pagination: {
            currentPage: 1,
            totalPages: 1,
            baseUrl: `/certificates-of-compliance?type=${organisationType}&tab=${tab}`
          },
          sort: {
            column: sortColumn,
            direction: 'asc',
            baseUrl: `/certificates-of-compliance?type=${organisationType}&tab=${tab}&page=1`
          }
        })

        const { result } = await inject(
          `/certificates-of-compliance?type=${organisationType}&tab=${tab}`
        )
        const $ = load(result)

        expect(result).toContain(emptyTabMessages[tab])
        expect($('table')).toHaveLength(0)
        // The report covers every organisation, so its button stays on an empty tab.
        expect(result).toContain('Download report (Excel)')
        expect(result).toContain('<strong>0</strong>')
      }
    )
  })

  describe('Per-tab sort retention', () => {
    let sortSessionCookie

    beforeAll(async () => {
      sortSessionCookie = await app.signIn()
    })

    test('Should include restored sort in pagination links after returning to a tab', async () => {
      let cookie = sortSessionCookie

      let response = await app.get(
        '/certificates-of-compliance?tab=pending&sort=DateSubmitted[desc]',
        cookie
      )
      cookie = app.nextCookie(response, cookie)

      response = await app.get(
        '/certificates-of-compliance?tab=accepted',
        cookie
      )
      cookie = app.nextCookie(response, cookie)

      response = await app.get(
        '/certificates-of-compliance?tab=pending',
        cookie
      )

      expect(response.result).toContain('sort=DateSubmitted[asc]')
      expect(response.result).toContain('aria-sort="descending"')
    })

    test('Should clear sort when navigating via tab links', async () => {
      let cookie = sortSessionCookie

      // Apply a custom sort on the pending tab
      let response = await app.get(
        '/certificates-of-compliance?tab=pending&sort=RecyclingObligations[desc]',
        cookie
      )
      cookie = app.nextCookie(response, cookie)

      // Verify the tab link contains clearSort=true
      const $ = load(response.result)
      let pendingTabHref = $('.govuk-tabs__tab').first().attr('href') // "Pending" is the first tab
      expect(pendingTabHref).toContain('clearSort=true')

      if (pendingTabHref.startsWith('?')) {
        pendingTabHref = '/certificates-of-compliance' + pendingTabHref
      }

      // Navigate back to the pending tab via its tab link
      response = await app.get(pendingTabHref, cookie)

      const $after = load(response.result)

      // Verify sort was reset to the default DateSubmitted descending (which renders a link to toggle to ascending)
      expect($after('th[aria-sort="descending"]').text().trim()).toContain(
        'Date submitted'
      )
    })
  })

  describe('Regulator country filter', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    test('passes session regulator country to the list and search services', async () => {
      vi.spyOn(
        listService,
        'getCertificatesOfComplianceViewModel'
      ).mockResolvedValue({
        heading: 'View certificates and statements of compliance',
        backlink: './',
        complianceYear: '2026',
        totalPending: 0,
        totalAccepted: 0,
        totalNotSubmitted: 0,
        organisationType: 'direct-producers',
        activeTab: 'pending',
        items: [],
        emptyTabMessage: emptyTabMessages.pending,
        pagination: {
          currentPage: 1,
          totalPages: 1,
          baseUrl:
            '/certificates-of-compliance?type=direct-producers&tab=pending'
        },
        sort: {
          column: 'DateSubmitted',
          direction: 'desc',
          baseUrl:
            '/certificates-of-compliance?type=direct-producers&tab=pending&page=1'
        }
      })
      const searchSpy = vi
        .spyOn(searchService, 'getComplianceSearchResults')
        .mockResolvedValue([])

      await inject(
        '/certificates-of-compliance?type=direct-producers&tab=pending&search=Acme'
      )

      expect(
        listService.getCertificatesOfComplianceViewModel
      ).toHaveBeenCalledWith(
        'direct-producers',
        'pending',
        1,
        'DateSubmitted',
        'desc',
        expect.objectContaining({ country: 'GB-ENG' })
      )
      expect(searchSpy).toHaveBeenCalledWith(
        'direct-producers',
        'Acme',
        undefined,
        'GB-ENG',
        expect.objectContaining({ locale: 'en' })
      )
    })

    test('passes null country when session user has unmapped nationId', async () => {
      vi.spyOn(getSessionUserModule, 'getSessionUser').mockReturnValue({
        nationId: 99
      })
      vi.spyOn(
        listService,
        'getCertificatesOfComplianceViewModel'
      ).mockResolvedValue({
        heading: 'View certificates and statements of compliance',
        backlink: './',
        complianceYear: '2026',
        totalPending: 0,
        totalAccepted: 0,
        totalNotSubmitted: 0,
        organisationType: 'direct-producers',
        activeTab: 'pending',
        items: [],
        emptyTabMessage: emptyTabMessages.pending,
        pagination: {
          currentPage: 1,
          totalPages: 1,
          baseUrl:
            '/certificates-of-compliance?type=direct-producers&tab=pending'
        },
        sort: {
          column: 'DateSubmitted',
          direction: 'desc',
          baseUrl:
            '/certificates-of-compliance?type=direct-producers&tab=pending&page=1'
        }
      })

      await inject(
        '/certificates-of-compliance?type=direct-producers&tab=pending'
      )

      expect(
        listService.getCertificatesOfComplianceViewModel
      ).toHaveBeenCalledWith(
        'direct-producers',
        'pending',
        1,
        'DateSubmitted',
        'desc',
        expect.objectContaining({ country: null })
      )
    })

    test('passes null country to search when session user has unmapped nationId', async () => {
      vi.spyOn(getSessionUserModule, 'getSessionUser').mockReturnValue({
        nationId: 99
      })
      const searchSpy = vi
        .spyOn(searchService, 'getComplianceSearchResults')
        .mockResolvedValue({ items: [], total: 0, truncated: false })

      await inject(
        '/certificates-of-compliance?type=direct-producers&tab=pending&search=Acme'
      )

      expect(searchSpy).toHaveBeenCalledWith(
        'direct-producers',
        'Acme',
        undefined,
        null,
        expect.objectContaining({ locale: 'en' })
      )
    })
  })

  describe('Case management search', () => {
    beforeEach(() => {
      config.set('caseManagement.enabled', true)
    })

    afterEach(() => {
      config.set('caseManagement.enabled', false)
    })

    const searchFor = (term, type = 'direct-producers') =>
      inject(
        `/certificates-of-compliance?type=${type}&search=${encodeURIComponent(term)}`
      )

    test('shows case management search columns and formatted date', async () => {
      const caseId = randomUUID()
      givenCases([
        makeCaseRecord(1, {
          id: caseId,
          submittedAt: '2026-12-21T15:42:53.468Z',
          displayData: {
            organisationName: {
              value: 'Searchable Producer Ltd',
              type: 'string'
            },
            organisationReference: { value: '100501', type: 'string' },
            dateSubmitted: {
              value: '2026-12-15T10:30:00.000Z',
              type: 'date'
            }
          }
        })
      ])

      const { result } = await searchFor('Searchable')
      const $ = load(result)

      expect($('#search-results').text()).toContain('Date submitted')
      expect($('#search-results').text()).toContain('Assigned to')
      expect($('#search-results').text()).toContain('Actioned by')
      expect($('#search-results').text()).not.toContain('Recycling obligations')
      expect($('#search-results').text()).toContain('15 December 2026')
      expect($('#search-results').text()).not.toContain('21 December 2026')
      expect(
        $(
          `a[href="/certificates-of-compliance/cases/CSoC/${caseId}?type=direct-producers&tab=unassigned"]`
        ).length
      ).toBeGreaterThan(0)
    })

    test('filters by direct producers tab only', async () => {
      givenCases([
        makeCaseRecord(1, {
          producerType: 'DIRECT_PRODUCER',
          displayData: {
            organisationName: {
              value: 'Shared Name Direct Ltd',
              type: 'string'
            },
            organisationReference: { value: '100601', type: 'string' }
          }
        }),
        makeCaseRecord(2, {
          producerType: 'COMPLIANCE_SCHEME',
          displayData: {
            organisationName: {
              value: 'Shared Name Scheme Ltd',
              type: 'string'
            },
            organisationReference: { value: '200601', type: 'string' }
          }
        })
      ])

      const { result } = await searchFor('Shared Name')
      expect(result).toContain('Shared Name Direct Ltd')
      expect(result).not.toContain('Shared Name Scheme Ltd')
    })

    test('filters by compliance schemes tab only', async () => {
      givenCases([
        makeCaseRecord(1, {
          producerType: 'DIRECT_PRODUCER',
          displayData: {
            organisationName: {
              value: 'Tab Split Direct Ltd',
              type: 'string'
            },
            organisationReference: { value: '100602', type: 'string' }
          }
        }),
        makeCaseRecord(2, {
          producerType: 'COMPLIANCE_SCHEME',
          displayData: {
            organisationName: {
              value: 'Tab Split Scheme Ltd',
              type: 'string'
            },
            organisationReference: { value: '200602', type: 'string' }
          }
        })
      ])

      const { result } = await searchFor('Tab Split', 'compliance-schemes')
      expect(result).toContain('Tab Split Scheme Ltd')
      expect(result).not.toContain('Tab Split Direct Ltd')
    })

    test('does not show cases from another nation', async () => {
      givenCases([
        makeCaseRecord(1, {
          nation: 'ENGLAND',
          displayData: {
            organisationName: { value: 'Nation Filter EA Ltd', type: 'string' },
            organisationReference: { value: '100603', type: 'string' }
          }
        }),
        makeCaseRecord(2, {
          nation: 'SCOTLAND',
          displayData: {
            organisationName: {
              value: 'Nation Filter SEPA Ltd',
              type: 'string'
            },
            organisationReference: { value: '100604', type: 'string' }
          }
        })
      ])

      const { result } = await searchFor('Nation Filter')
      expect(result).toContain('Nation Filter EA Ltd')
      expect(result).not.toContain('Nation Filter SEPA Ltd')
    })

    test('shows assigned and actioned by per case state', async () => {
      givenCases([
        makeCaseRecord(1, {
          displayData: {
            organisationName: { value: 'Col Pending Ltd', type: 'string' },
            organisationReference: { value: '100701', type: 'string' }
          }
        }),
        makeCaseRecord(2, {
          assignedToId: 'caseworker-1',
          assignedToName: 'Jamie Walker',
          displayData: {
            organisationName: { value: 'Col Assigned Ltd', type: 'string' },
            organisationReference: { value: '100702', type: 'string' }
          }
        }),
        makeCaseRecord(3, {
          stateId: 'ACCEPTED',
          isTerminal: true,
          closedByName: 'Alex Regulator',
          displayData: {
            organisationName: { value: 'Col Accepted Ltd', type: 'string' },
            organisationReference: { value: '100703', type: 'string' }
          }
        }),
        makeCaseRecord(4, {
          stateId: 'CANCELLED',
          isTerminal: true,
          closedByName: 'Casey Closer',
          displayData: {
            organisationName: { value: 'Col Cancelled Ltd', type: 'string' },
            organisationReference: { value: '100704', type: 'string' }
          }
        })
      ])

      const { result } = await searchFor('Col ')
      const $ = load(result)
      const body = $('#search-results').text()
      expect(body).toContain('Unassigned')
      expect(body).toContain('Jamie Walker')
      expect(body).toContain('Alex Regulator')
      expect(body).toContain('Casey Closer')
      const notApplicablePattern = new RegExp(NOT_APPLICABLE, 'g')
      expect(body.match(notApplicablePattern)?.length).toBeGreaterThanOrEqual(4)
    })
  })

  describe('Query parameter validation', () => {
    test('Should return 400 for an unknown organisation type', async () => {
      const { statusCode } = await inject(
        '/certificates-of-compliance?type=banana'
      )

      expect(statusCode).toBe(statusCodes.badRequest)
    })

    test('Should return 400 for an unknown submission status', async () => {
      const { statusCode } = await inject(
        '/certificates-of-compliance?tab=banana'
      )

      expect(statusCode).toBe(statusCodes.badRequest)
    })

    test.each(['direct-producers', 'compliance-schemes'])(
      'Should accept the valid organisation type %s',
      async (type) => {
        const { statusCode } = await inject(
          `/certificates-of-compliance?type=${type}`
        )

        expect(statusCode).toBe(statusCodes.ok)
      }
    )

    test.each(['pending', 'accepted', 'not-submitted'])(
      'Should accept the valid submission status %s',
      async (tab) => {
        const { statusCode } = await inject(
          `/certificates-of-compliance?tab=${tab}`
        )

        expect(statusCode).toBe(statusCodes.ok)
      }
    )

    test.each([
      'type=case%20randomblob(1000000)%20when%20not%20null%20then%201%20else%201%20end',
      "sort=DateSubmitted%5Bdesc%5D'%20OR%20'1'%3D'1",
      'sort=DateSubmitted%5Binvalid%5D',
      'sortDirection=invalid',
      'clearSort=invalid',
      'page=1%20OR%201%3D1',
      "lang=en-GB'%20OR%201%3D1",
      'search=foo&search=bar',
      'sort=DateSubmitted%5Bdesc%5D&sort=DateSubmitted%5Basc%5D'
    ])('Should return 400 for invalid query parameter %s', async (query) => {
      const { statusCode } = await inject(
        `/certificates-of-compliance?${query}`
      )

      expect(statusCode).toBe(statusCodes.badRequest)
    })

    test('Should reject invalid query params before calling the Account API', async () => {
      const getAccountSpy = vi.spyOn(
        AccountApiService.prototype,
        'getAccountDetailsById'
      )
      try {
        const { statusCode } = await inject(
          '/certificates-of-compliance?type=case%20randomblob(1000000)%20when%20not%20null%20then%201%20else%201%20end'
        )

        expect(statusCode).toBe(statusCodes.badRequest)
        expect(getAccountSpy).not.toHaveBeenCalled()
      } finally {
        getAccountSpy.mockRestore()
      }
    })
  })

  // These rules used to live in the frontend's own diff and were unit-tested
  // against it. The unsubmitted endpoint owns them now, so they are asserted
  // through the whole stack — store, handler, client, mapper, template — which is
  // the only place left that can honestly exercise them.
  describe('not-submitted membership', () => {
    test('Should list an organisation whose only declaration was cancelled', async () => {
      app.given([
        { name: 'Cancelled Only Ltd', status: 'cancelled' },
        { name: 'Never Submitted Ltd', status: 'not-submitted' },
        { name: 'Pending Ltd', status: 'pending' }
      ])

      const { payload } = await inject(
        '/certificates-of-compliance?type=direct-producers&tab=not-submitted'
      )

      expect(payload).toContain('Cancelled Only Ltd')
      expect(payload).toContain('Never Submitted Ltd')
      expect(payload).not.toContain('Pending Ltd')
    })

    test('Should count an organisation once even when it holds several declarations', async () => {
      app.given([
        {
          name: 'Resubmitted Ltd',
          status: 'pending',
          history: [{ status: 'cancelled' }]
        },
        { name: 'Never Submitted Ltd', status: 'not-submitted' }
      ])

      const { payload } = await inject(
        '/certificates-of-compliance?type=direct-producers&tab=not-submitted'
      )
      const $ = load(payload)

      expect($('table tbody tr')).toHaveLength(1)
      expect(payload).toContain('Never Submitted Ltd')
    })
  })

  // The page number and sort column now travel to the API instead of being
  // applied to an in-memory list, so a junk value has to be resolved before it
  // gets there or the tab 500s.
  describe('not-submitted request hardening', () => {
    test.each(['abc', '0', '-1'])(
      'Should fall back to page 1 for the invalid page value %s',
      async (page) => {
        const { statusCode } = await inject(
          `/certificates-of-compliance?type=direct-producers&tab=not-submitted&page=${page}`
        )

        expect(statusCode).toBe(statusCodes.ok)
      }
    )

    test.each(['DateSubmitted[desc]', 'Regulation43[asc]', 'Nonsense[asc]'])(
      'Should fall back to the default sort for the unsupported column %s',
      async (sort) => {
        const { statusCode } = await inject(
          `/certificates-of-compliance?type=direct-producers&tab=not-submitted&sort=${sort}`
        )

        expect(statusCode).toBe(statusCodes.ok)
      }
    )
  })

  describe('Scrollable panes', () => {
    test('Should wrap data tables in moj-scrollable-pane', async () => {
      app.given([
        {
          name: 'Aldbury Producers Ltd',
          organisationId: '12345',
          reference: '100504',
          status: 'pending',
          dateSubmitted: '2027-02-14'
        }
      ])
      const { payload } = await inject(
        '/certificates-of-compliance?type=direct-producers&tab=pending'
      )
      const $ = load(payload)
      const tables = $('table.govuk-table.v3-compact-table')
      expect(tables.length).toBeGreaterThan(0)

      tables.each((_, table) => {
        const parent = $(table).parent()
        expect(parent.hasClass('moj-scrollable-pane')).toBe(true)
        expect(parent.attr('role')).toBe('region')
        expect(parent.attr('tabindex')).toBe('0')
      })
    })
  })
})
