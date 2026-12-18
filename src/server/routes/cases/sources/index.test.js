import { describe, expect, test } from 'vitest'

import { getCaseTypeSource } from './index.js'
import { CSOC_SUBMISSION_PARTIAL } from './csoc.js'

describe('cases/sources/index', () => {
  test('resolves CSoC case type case-insensitively', () => {
    const source = getCaseTypeSource('csoc')
    expect(source).toBeDefined()
    expect(source.submissionPartial).toBe(CSOC_SUBMISSION_PARTIAL)
    expect(typeof source.fetchSubmission).toBe('function')
  })

  test('resolves CSoCCancelledAfterAcceptance with the CSoC submission source', () => {
    const source = getCaseTypeSource('CSoCCancelledAfterAcceptance')
    expect(source).toBe(getCaseTypeSource('CSoC'))
  })

  test('returns null for an unknown case type', () => {
    expect(getCaseTypeSource('Other')).toBeNull()
    expect(getCaseTypeSource(null)).toBeNull()
    expect(getCaseTypeSource(undefined)).toBeNull()
  })
})
