import { randomUUID } from 'node:crypto'

import { caseManagementHandlers } from '#mocks/case-management/handlers.js'
import { createCaseManagementStore } from '#mocks/case-management/store.js'
import { getMockServer } from '#mocks/server.js'

const CASE_SUFFIX_PAD_LENGTH = 3
const BASE_SUBMITTED_AT_MS = Date.parse('2026-12-15T10:30:00.000Z')
const ONE_MINUTE_MS = 60_000
const BASE_ORGANISATION_ID = 100_000

export function givenCases(records) {
  const store = createCaseManagementStore(records)
  getMockServer().use(...caseManagementHandlers(store))
  return store
}

export function makeCaseRecord(index, overrides = {}) {
  const orgNamePrefix =
    overrides.producerType === 'COMPLIANCE_SCHEME' ? 'Scheme' : 'Producer'
  const suffix = String(index).padStart(CASE_SUFFIX_PAD_LENGTH, '0')
  const record = {
    id: randomUUID(),
    caseType: 'CSoC',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt: new Date(
      BASE_SUBMITTED_AT_MS - index * ONE_MINUTE_MS
    ).toISOString(),
    nation: 'ENGLAND',
    orgId: String(BASE_ORGANISATION_ID + index),
    assignedToId: null,
    assignedToName: null,
    producerType: 'DIRECT_PRODUCER',
    displayData: {
      organisationName: {
        value: `${orgNamePrefix} ${suffix} Ltd`,
        type: 'string'
      },
      organisationReference: {
        value: String(BASE_ORGANISATION_ID + index),
        type: 'string'
      },
      obligationYear: { value: '2026', type: 'number' }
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
  record.displayData = {
    obligationYear: { value: '2026', type: 'number' },
    ...record.displayData
  }
  return record
}

export async function followRedirect(app, postRes, cookie) {
  const nextCookie = app.nextCookie(postRes, cookie)
  const response = await app.get(postRes.headers.location, nextCookie)
  return {
    response,
    cookie: app.nextCookie(response, nextCookie)
  }
}
