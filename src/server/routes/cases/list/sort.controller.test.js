import * as cheerio from 'cheerio'

import { config } from '#config/config.js'
import { MOCK_AUTH_USER_OIDS } from '#mocks/mock-auth-users.js'
import { getMockServer } from '#mocks/server.js'
import { setupRegulatorsApp } from '#test-helpers/msw/harness.js'
import { givenCases, makeCaseRecord } from '#test-helpers/cases-list.js'

const ORGANISATION_NAME = 'Organisation name'
const DATE_SUBMITTED = 'Date submitted'
const SUBMISSION_STATUS = 'Submission status'
const ACTIONED_BY = 'Actioned by'

const ASSIGNED_TO_ME = {
  assignedToId: MOCK_AUTH_USER_OIDS.en,
  assignedToName: 'James Walker'
}

const LIST_COLUMNS = [
  [ORGANISATION_NAME, 'name'],
  [DATE_SUBMITTED, 'date'],
  [SUBMISSION_STATUS, 'status']
]

// The sortable tabs: how to make a case that lists on the tab, how to spot the
// tab's own list request among the count requests, and its sortable columns.
const SORTABLE_TABS = [
  {
    tab: 'unassigned',
    caseOverrides: {},
    isTabRequest: (url) => url.searchParams.get('assignedTo') === 'nobody',
    columns: LIST_COLUMNS,
    defaultDirection: 'asc',
    defaultOrder: ['Alpha Ltd', 'charlie Ltd', 'Bravo Ltd']
  },
  {
    tab: 'assigned-to-me',
    caseOverrides: ASSIGNED_TO_ME,
    isTabRequest: (url) => url.searchParams.get('assignedTo') === 'self',
    columns: LIST_COLUMNS,
    defaultDirection: 'asc',
    defaultOrder: ['Alpha Ltd', 'charlie Ltd', 'Bravo Ltd']
  },
  {
    tab: 'completed',
    caseOverrides: {
      stateId: 'ACCEPTED',
      isTerminal: true,
      assignedToName: 'James Walker'
    },
    isTabRequest: (url) => url.searchParams.get('isTerminal') === 'true',
    columns: [...LIST_COLUMNS, [ACTIONED_BY, 'assignee']],
    defaultDirection: 'desc',
    defaultOrder: ['Bravo Ltd', 'charlie Ltd', 'Alpha Ltd']
  }
]

// The tabs with a bulk action form, which carries the sort through the action.
// `formQuery` is what the form's action URL carries ahead of the sort: unassign
// serves more than one tab, so it names the tab it was posted from.
const BULK_ACTION_TABS = [
  {
    tab: 'unassigned',
    caseOverrides: {},
    action: '/cases/assign-to-me',
    formQuery: 'type=direct-producers'
  },
  {
    tab: 'assigned-to-me',
    caseOverrides: ASSIGNED_TO_ME,
    action: '/cases/unassign',
    formQuery: 'type=direct-producers&tab=assigned-to-me'
  }
]

function sortCasesFor(columns) {
  return columns.flatMap(([label, column]) => [
    [`${column}[asc]`, column, 'asc', label],
    [`${column}[desc]`, column, 'desc', label]
  ])
}

// The link each sortable header gives when the list has its default sort of
// date submitted: that header toggles the direction, every other column starts
// ascending.
function defaultSortHref(listPath, column, defaultDirection) {
  if (column !== 'date') {
    return `${listPath}&sort=${column}[asc]`
  }
  return `${listPath}&sort=date[${defaultDirection === 'asc' ? 'desc' : 'asc'}]`
}

function namedCase(index, name, overrides = {}) {
  return makeCaseRecord(index, {
    displayData: { organisationName: { value: name, type: 'string' } },
    ...overrides
  })
}

// Records every request the app makes to the Case Management list endpoint.
function captureCaseListRequests() {
  const listUrl = `${config.get('caseManagementApi.baseUrl').replace(/\/+$/, '')}/cases`
  const urls = []
  const listener = ({ request }) => {
    const url = new URL(request.url)
    if (
      request.method === 'GET' &&
      `${url.origin}${url.pathname}` === listUrl
    ) {
      urls.push(url)
    }
  }
  getMockServer().events.on('request:start', listener)
  return {
    urls,
    stop: () => getMockServer().events.removeListener('request:start', listener)
  }
}

function headerFor($, label) {
  return $('thead th')
    .filter((_, th) => $(th).text().trim() === label)
    .first()
}

function organisationNames($) {
  return $('tbody tr td:nth-child(2)')
    .map((_, td) => $(td).text().trim())
    .get()
}

describe('#casesList sorting', () => {
  const app = setupRegulatorsApp()
  let capture

  beforeEach(() => {
    config.set('caseManagement.enabled', true)
    capture = captureCaseListRequests()
  })

  afterEach(() => {
    capture.stop()
    config.set('caseManagement.enabled', false)
  })

  describe.each(SORTABLE_TABS)(
    'on the $tab tab',
    ({
      tab,
      caseOverrides,
      isTabRequest,
      columns,
      defaultDirection,
      defaultOrder
    }) => {
      const defaultLabel =
        defaultDirection === 'asc' ? 'oldest first' : 'newest first'
      const listPath = `/cases?type=direct-producers&tab=${tab}`
      const tabCase = (index, name) => namedCase(index, name, caseOverrides)
      const tabCases = (count) =>
        Array.from({ length: count }, (_, index) =>
          makeCaseRecord(index + 1, caseOverrides)
        )
      const tabRequest = () => capture.urls.find(isTabRequest)

      it(`makes its columns sortable, date submitted ${defaultLabel} by default`, async () => {
        // Arrange
        givenCases([tabCase(1, 'Acme Ltd')])

        // Act
        const response = await app.get(listPath)

        // Assert
        const $ = cheerio.load(response.payload)
        for (const [label, column] of columns) {
          const header = headerFor($, label)
          expect(header.attr('aria-sort')).toBe(
            column === 'date' ? `${defaultDirection}ending` : 'none'
          )
          expect(header.find('a').attr('href')).toBe(
            defaultSortHref(listPath, column, defaultDirection)
          )
        }
        expect($('thead th a')).toHaveLength(columns.length)
        expect(headerFor($, 'Organisation ID').find('a')).toHaveLength(0)
      })

      it.each(sortCasesFor(columns))(
        'asks Case Management for sort=%s as separate sort and dir',
        async (query, column, direction, label) => {
          // Arrange
          givenCases([tabCase(1, 'Acme Ltd')])

          // Act
          const response = await app.get(`${listPath}&sort=${query}`)

          // Assert
          expect(tabRequest().searchParams.get('sort')).toBe(column)
          expect(tabRequest().searchParams.get('dir')).toBe(direction)

          const $ = cheerio.load(response.payload)
          const header = headerFor($, label)
          const toggled = direction === 'asc' ? 'desc' : 'asc'
          expect(header.attr('aria-sort')).toBe(`${direction}ending`)
          expect(header.find('a').attr('href')).toBe(
            `${listPath}&sort=${column}[${toggled}]`
          )
        }
      )

      it(`asks Case Management for date submitted ${defaultLabel} when no sort is chosen`, async () => {
        // Arrange
        givenCases([tabCase(1, 'Acme Ltd')])

        // Act
        await app.get(listPath)

        // Assert
        expect(tabRequest().searchParams.get('sort')).toBe('date')
        expect(tabRequest().searchParams.get('dir')).toBe(defaultDirection)
      })

      it('sorts only its own list, not the other tabs’ count requests', async () => {
        // Arrange
        givenCases([tabCase(1, 'Acme Ltd')])

        // Act
        await app.get(`${listPath}&sort=date[desc]`)

        // Assert
        const others = capture.urls.filter((url) => !isTabRequest(url))
        expect(others).toHaveLength(3)
        for (const url of others) {
          expect(url.searchParams.has('sort')).toBe(false)
        }
      })

      it.each([
        ['', defaultOrder],
        ['&sort=name[asc]', ['Alpha Ltd', 'Bravo Ltd', 'charlie Ltd']],
        ['&sort=name[desc]', ['charlie Ltd', 'Bravo Ltd', 'Alpha Ltd']]
      ])('lists the cases in order for "%s"', async (query, expected) => {
        // Arrange
        givenCases([
          tabCase(1, 'Bravo Ltd'),
          tabCase(2, 'charlie Ltd'),
          tabCase(3, 'Alpha Ltd')
        ])

        // Act
        const response = await app.get(`${listPath}${query}`)

        // Assert
        expect(organisationNames(cheerio.load(response.payload))).toEqual(
          expected
        )
      })

      it('keeps a chosen sort when paging', async () => {
        // Arrange
        givenCases(tabCases(25))

        // Act
        const page1 = await app.get(`${listPath}&sort=name[desc]`)
        const page2 = await app.get(`${listPath}&sort=name[desc]&page=2`)

        // Assert
        const $page1 = cheerio.load(page1.payload)
        expect($page1('a[rel="next"]').attr('href')).toBe(
          `${listPath}&sort=name[desc]&page=2`
        )
        expect(organisationNames($page1)[0]).toBe('Producer 025 Ltd')
        expect(organisationNames(cheerio.load(page2.payload))).toEqual([
          'Producer 005 Ltd',
          'Producer 004 Ltd',
          'Producer 003 Ltd',
          'Producer 002 Ltd',
          'Producer 001 Ltd'
        ])
      })

      it('leaves the default sort out of the page links and the form', async () => {
        // Arrange
        givenCases(tabCases(25))

        // Act
        const response = await app.get(listPath)

        // Assert
        const $ = cheerio.load(response.payload)
        expect($('a[rel="next"]').attr('href')).toBe(`${listPath}&page=2`)
        expect($('form input[name="sort"]')).toHaveLength(0)
      })

      it('starts a new sort from page 1', async () => {
        // Arrange
        givenCases(tabCases(25))

        // Act
        const response = await app.get(`${listPath}&sort=name[asc]&page=2`)

        // Assert
        const href = headerFor(
          cheerio.load(response.payload),
          ORGANISATION_NAME
        )
          .find('a')
          .attr('href')
        expect(href).not.toContain('page=')
      })

      it('keeps the Welsh language on the sort links', async () => {
        // Arrange
        givenCases([tabCase(1, 'Acme Ltd')])

        // Act
        const response = await app.get(`${listPath}&lang=cy`)

        // Assert
        const $ = cheerio.load(response.payload)
        const hrefs = $('thead th a')
          .map((_, a) => $(a).attr('href'))
          .get()
        expect(hrefs).toEqual(
          columns.map(([, column]) =>
            defaultSortHref(`${listPath}&lang=cy`, column, defaultDirection)
          )
        )
      })
    }
  )

  describe.each(BULK_ACTION_TABS)(
    'the $tab tab bulk action',
    ({ tab, caseOverrides, action, formQuery }) => {
      const listPath = `/cases?type=direct-producers&tab=${tab}`
      const tabCase = (index, name) => namedCase(index, name, caseOverrides)

      it('posts a chosen sort with the form', async () => {
        // Arrange
        givenCases([tabCase(1, 'Acme Ltd')])

        // Act
        const response = await app.get(`${listPath}&sort=date[desc]`)

        // Assert
        const $ = cheerio.load(response.payload)
        expect($('form input[name="sort"]').val()).toBe('date[desc]')
      })

      it('returns to the sorted list after the bulk action', async () => {
        // Arrange
        const target = tabCase(1, 'Acme Ltd')
        givenCases([target, tabCase(2, 'Bravo Ltd')])
        const cookie = await app.signIn()

        // Act
        const response = await app.post(
          action,
          `type=direct-producers&page=1&sort=${encodeURIComponent('name[desc]')}&caseIds=${target.id}`,
          cookie
        )

        // Assert
        expect(response.statusCode).toBe(302)
        expect(response.headers.location).toBe(
          `${listPath}&sort=name%5Bdesc%5D`
        )
      })

      it('is a bad request to post an invalid sort', async () => {
        // Arrange
        const target = tabCase(1, 'Acme Ltd')
        givenCases([target])
        const cookie = await app.signIn()

        // Act
        const response = await app.post(
          action,
          `type=direct-producers&page=1&sort=name&caseIds=${target.id}`,
          cookie
        )

        // Assert
        expect(response.statusCode).toBe(400)
      })

      it('carries a chosen sort on the form action', async () => {
        // Arrange
        givenCases([tabCase(1, 'Acme Ltd')])

        // Act
        const response = await app.get(`${listPath}&sort=date[desc]`)

        // Assert
        expect(
          cheerio
            .load(response.payload)('form:has(input[name="actorToken"])')
            .attr('action')
        ).toBe(`${action}?${formQuery}&sort=date%5Bdesc%5D`)
      })

      it('keeps the sort when the session had expired before the action', async () => {
        // Arrange
        givenCases([tabCase(1, 'Acme Ltd')])
        const cookie = await app.signIn()

        // Act
        const response = await app.get(
          `${action}?type=direct-producers&sort=${encodeURIComponent('name[desc]')}`,
          cookie
        )

        // Assert
        expect(response.statusCode).toBe(302)
        expect(response.headers.location).toBe(
          `${listPath}&sort=name%5Bdesc%5D`
        )
      })

      it('keeps the sort through signing in again before the action', async () => {
        // Arrange
        const target = tabCase(1, 'Acme Ltd')
        givenCases([target])
        const listCookie = await app.signIn()
        const listResponse = await app.get(
          `${listPath}&sort=name[desc]`,
          listCookie
        )
        const actorToken = cheerio
          .load(listResponse.payload)('input[name="actorToken"]')
          .val()
        const anonCookie = await app.anonCrumb()

        // Act
        const unauthPost = await app.post(
          `${action}?type=direct-producers&sort=${encodeURIComponent('name[desc]')}`,
          `type=direct-producers&page=1&sort=${encodeURIComponent('name[desc]')}&actorToken=${encodeURIComponent(actorToken)}&caseIds=${target.id}`,
          anonCookie
        )
        const afterUnauth = app.nextCookie(unauthPost, anonCookie)
        const signinRes = await app.server.inject({
          method: 'GET',
          url: '/signin-oidc',
          headers: { cookie: afterUnauth }
        })
        const actionRes = await app.get(
          signinRes.headers.location,
          app.nextCookie(signinRes, afterUnauth)
        )

        // Assert
        expect(unauthPost.headers.location).toBe('/signin-oidc')
        expect(actionRes.statusCode).toBe(302)
        expect(actionRes.headers.location).toBe(
          `${listPath}&sort=name%5Bdesc%5D`
        )
      })

      it('is a bad request to post a sort the tab does not offer', async () => {
        // Arrange
        const target = tabCase(1, 'Acme Ltd')
        givenCases([target])
        const cookie = await app.signIn()

        // Act
        const response = await app.post(
          action,
          `type=direct-producers&page=1&sort=${encodeURIComponent('assignee[asc]')}&caseIds=${target.id}`,
          cookie
        )

        // Assert
        expect(response.statusCode).toBe(400)
      })
    }
  )

  it('does not sort the assigned to team tab', async () => {
    // Arrange
    givenCases([namedCase(1, 'Acme Ltd')])

    // Act
    const response = await app.get('/cases?tab=assigned-to-team&sort=name[asc]')

    // Assert
    expect(response.statusCode).toBe(200)
    expect(cheerio.load(response.payload)('thead th a')).toHaveLength(0)
    for (const url of capture.urls) {
      expect(url.searchParams.has('sort')).toBe(false)
    }
  })

  it('lists completed cases by who actioned them', async () => {
    // Arrange
    const completed = { stateId: 'ACCEPTED', isTerminal: true }
    givenCases([
      namedCase(1, 'Bravo Ltd', { ...completed, assignedToName: 'Sam Jones' }),
      namedCase(2, 'Alpha Ltd', { ...completed, assignedToName: 'alex Kerr' }),
      namedCase(3, 'Charlie Ltd', { ...completed, assignedToName: 'Max Lee' })
    ])

    // Act
    const ascending = await app.get('/cases?tab=completed&sort=assignee[asc]')
    const descending = await app.get('/cases?tab=completed&sort=assignee[desc]')

    // Assert
    expect(organisationNames(cheerio.load(ascending.payload))).toEqual([
      'Alpha Ltd',
      'Charlie Ltd',
      'Bravo Ltd'
    ])
    expect(organisationNames(cheerio.load(descending.payload))).toEqual([
      'Bravo Ltd',
      'Charlie Ltd',
      'Alpha Ltd'
    ])
  })

  it.each(['unassigned', 'assigned-to-me'])(
    'is a bad request to sort the %s tab by actioned by',
    async (tab) => {
      // Act
      const response = await app.get(
        `/cases?tab=${tab}&sort=${encodeURIComponent('assignee[asc]')}`
      )

      // Assert
      expect(response.statusCode).toBe(400)
    }
  )

  it.each([
    'name',
    'name[up]',
    'OrganisationName[asc]',
    'name[asc],date[desc]'
  ])('is a bad request for sort=%s', async (sort) => {
    // Act
    const response = await app.get(`/cases?sort=${encodeURIComponent(sort)}`)

    // Assert
    expect(response.statusCode).toBe(400)
  })

  describe('on the assigned-to-team tab', () => {
    const listPath = '/cases?type=direct-producers&tab=assigned-to-team'
    const colleagueCase = (index, name) =>
      namedCase(index, name, {
        assignedToId: 'colleague-oid',
        assignedToName: 'Test Colleague'
      })

    it('has no sortable columns and asks Case Management for no sort', async () => {
      // Arrange
      givenCases([colleagueCase(1, 'Acme Ltd')])

      // Act
      const response = await app.get(`${listPath}&sort=name[desc]`)

      // Assert
      expect(response.statusCode).toBe(200)
      const $ = cheerio.load(response.payload)
      expect($('thead th a')).toHaveLength(0)
      expect($('thead th[aria-sort]')).toHaveLength(0)
      expect($('form input[name="sort"]')).toHaveLength(0)
      const tabRequest = capture.urls.find(
        (url) => url.searchParams.get('assignedTo') === 'others'
      )
      expect(tabRequest.searchParams.has('sort')).toBe(false)
      expect(tabRequest.searchParams.has('dir')).toBe(false)
    })

    it('returns to the unsorted list after unassigning', async () => {
      // Arrange
      const target = colleagueCase(1, 'Acme Ltd')
      givenCases([target])
      const cookie = await app.signIn()

      // Act
      const response = await app.post(
        '/cases/unassign?type=direct-producers&tab=assigned-to-team',
        `type=direct-producers&page=1&sort=${encodeURIComponent('name[desc]')}&caseIds=${target.id}`,
        cookie
      )

      // Assert
      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(listPath)
    })
  })
})
