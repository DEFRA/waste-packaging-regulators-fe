import { describe, expect, test } from 'vitest'

import { buildCaseManagementTrustHeaders } from './cdp-trust-headers.js'

describe('buildCaseManagementTrustHeaders', () => {
  test('sets identity headers from session user', () => {
    const headers = buildCaseManagementTrustHeaders({
      sessionUser: {
        id: 'user-1',
        name: 'Alex Regulator',
        email: 'alex@example.com',
        nationId: 1
      },
      clientId: 'frontend',
      authKey: ''
    })

    expect(headers).toEqual({
      'x-cdp-client-id': 'frontend',
      'x-cdp-user-id': 'user-1',
      'x-cdp-user-name': 'Alex Regulator',
      'x-cdp-user-nation': 'ENGLAND',
      'x-cdp-user-email': 'alex@example.com'
    })
  })

  test('adds the API key header when authKey is set', () => {
    const headers = buildCaseManagementTrustHeaders({
      sessionUser: {
        id: 'user-1',
        name: 'Alex Regulator',
        email: 'alex@example.com',
        nationId: 4
      },
      clientId: 'frontend',
      authKey: 'test-auth-key'
    })

    expect(headers['x-cdp-auth-key']).toBe('test-auth-key')
    expect(headers['x-cdp-user-nation']).toBe('WALES')
  })
})
