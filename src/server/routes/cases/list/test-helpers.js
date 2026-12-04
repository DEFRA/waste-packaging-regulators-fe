import { randomUUID } from 'node:crypto'

import { caseManagementHandlers } from '#mocks/case-management/handlers.js'
import { createCaseManagementStore } from '#mocks/case-management/store.js'
import { getMockServer } from '#mocks/server.js'

export function givenCases(records) {
  const store = createCaseManagementStore(records)
  getMockServer().use(...caseManagementHandlers(store))
  return store
}

export function makeCaseRecord(index, overrides = {}) {
  const orgNamePrefix =
    overrides.producerType === 'COMPLIANCE_SCHEME' ? 'Scheme' : 'Producer'
  const suffix = String(index).padStart(3, '0')
  return {
    id: randomUUID(),
    caseType: 'CSoC',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt: new Date(
      Date.UTC(2026, 11, 15, 10, 30, 0) - index * 60000
    ).toISOString(),
    nation: 'ENGLAND',
    orgId: String(100000 + index),
    assignedToId: null,
    assignedToName: null,
    producerType: 'DIRECT_PRODUCER',
    displayData: {
      organisationName: {
        value: `${orgNamePrefix} ${suffix} Ltd`,
        type: 'string'
      }
    },
    timeline: [
      {
        action: 'case-created',
        actionDisplayName: 'Case created',
        performedAt: '2026-12-15T10:30:00.000Z',
        performedById: 'service:test',
        performedByName: 'System',
        details: {}
      }
    ],
    ...overrides
  }
}

export async function followRedirect(app, postRes, cookie) {
  const nextCookie = app.nextCookie(postRes, cookie)
  const response = await app.get(postRes.headers.location, nextCookie)
  return {
    response,
    cookie: app.nextCookie(response, nextCookie)
  }
}
