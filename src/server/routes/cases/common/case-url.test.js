import { describe, expect, test } from 'vitest'

import { buildCaseUrl } from './case-url.js'

describe('buildCaseUrl', () => {
  test('builds a case page address from the case type and id', () => {
    expect(buildCaseUrl({ caseType: 'CSoC', id: 'case-1' })).toBe(
      '/cases/CSoC/case-1'
    )
  })

  test('keeps the route prefix, the list tab, extra parameters with a value, and the language', () => {
    expect(
      buildCaseUrl({
        routePrefix: '/regulators',
        caseType: 'CSoC',
        id: 'case 1',
        suffix: '/cancel/check',
        query: { type: 'direct-producers', tab: 'assigned-to-me' },
        extraParams: { reason: 'producer-request', empty: '' },
        locale: 'cy'
      })
    ).toBe(
      '/regulators/cases/CSoC/case%201/cancel/check?type=direct-producers&tab=assigned-to-me&reason=producer-request&lang=cy'
    )
  })

  test('ignores query parameters other than the list tab', () => {
    expect(
      buildCaseUrl({
        caseType: 'CSoC',
        id: 'case-1',
        query: { type: 'compliance-schemes', page: '3' }
      })
    ).toBe('/cases/CSoC/case-1?type=compliance-schemes')
  })
})
