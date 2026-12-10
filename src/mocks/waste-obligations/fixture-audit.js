import {
  MOCK_CS_SUBMITTED_TIMESTAMP,
  MOCK_STATUS_ACCEPTED,
  MOCK_STATUS_CANCELLED,
  MOCK_STATUS_SUBMITTED
} from '#mocks/identities.js'
import {
  FIXTURE_SUBMITTER_JANE_DOE,
  FIXTURE_SUBMITTER_TEST_USER
} from './fixture-scalars.js'

export const mockSubmittedAuditEntry = {
  user: {
    id: 'fa6d3a77-be37-4530-bf7f-7d552ef94170',
    email: 'user@example.com',
    name: FIXTURE_SUBMITTER_TEST_USER
  },
  timestamp: '2026-07-02T16:12:48.816+00:00',
  action: MOCK_STATUS_SUBMITTED
}

export const mockComplianceSchemeSubmittedAuditEntry = {
  user: {
    id: 'b1c2d3e4-f5a6-7890-abcd-ef1234567890',
    email: 'jane.doe@ecopack.co.uk',
    name: FIXTURE_SUBMITTER_JANE_DOE
  },
  timestamp: MOCK_CS_SUBMITTED_TIMESTAMP,
  action: MOCK_STATUS_SUBMITTED
}

export const mockRegulator = {
  id: 'mock-regulator-1',
  name: 'James Walker',
  email: 'mock-regulator-1@example.test'
}

export const mockRegulator2 = {
  id: 'mock-regulator-2',
  email: 'mock-regulator-2@example.test'
}

export function acceptedAudit(timestamp, user = mockRegulator) {
  return {
    action: MOCK_STATUS_ACCEPTED,
    timestamp,
    user
  }
}

export function cancelledAudit(timestamp, reason, user = mockRegulator) {
  return {
    action: MOCK_STATUS_CANCELLED,
    timestamp,
    user,
    reason
  }
}
