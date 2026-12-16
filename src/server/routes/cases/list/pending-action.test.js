import { createHmac } from 'node:crypto'

import { config } from '#config/config.js'
import {
  clearPendingCaseAction,
  consumePendingCaseAction,
  createActorToken,
  PENDING_ACTION_TTL_MS,
  PENDING_CASE_ACTION_SESSION_KEY,
  storePendingCaseAction,
  verifyActorToken
} from './pending-action.js'

function signPayload(payloadB64) {
  return createHmac('sha256', config.get('session.cookie.password'))
    .update(`cases-actor:${payloadB64}`)
    .digest('base64url')
}

function makeFakeRequest(initialStore = {}) {
  const store = { ...initialStore }
  return {
    store,
    yar: {
      get: vi.fn((key) => store[key]),
      set: vi.fn((key, value) => {
        store[key] = value
      }),
      clear: vi.fn((key) => {
        delete store[key]
      })
    }
  }
}

describe('#pending-action', () => {
  describe('actorToken', () => {
    it('creates and verifies a signed token for a user ID', () => {
      const now = 1_700_000_000_000
      const token = createActorToken('user-oid-1', now)

      expect(typeof token).toBe('string')
      expect(verifyActorToken(token, now)).toBe('user-oid-1')
      expect(
        verifyActorToken(token, now + config.get('session.cache.ttl'))
      ).toBe('user-oid-1')
    })

    it('returns null from createActorToken for missing or non-string user IDs', () => {
      expect(createActorToken(undefined)).toBeNull()
      expect(createActorToken(null)).toBeNull()
      expect(createActorToken('')).toBeNull()
      expect(createActorToken(123)).toBeNull()
    })

    it('rejects empty, malformed, tampered, wrong-length, or expired tokens', () => {
      const now = 1_700_000_000_000
      const token = createActorToken('user-oid-1', now)
      const [payloadB64, sigB64] = token.split('.')

      expect(verifyActorToken(undefined, now)).toBeNull()
      expect(verifyActorToken('', now)).toBeNull()
      expect(verifyActorToken('singlepart', now)).toBeNull()
      expect(verifyActorToken('a.b.c', now)).toBeNull()
      expect(verifyActorToken(`.${sigB64}`, now)).toBeNull()
      expect(verifyActorToken(`${payloadB64}.`, now)).toBeNull()

      const tamperedPayload = Buffer.from(
        JSON.stringify({ oid: 'user-oid-2', exp: now + 60_000 }),
        'utf8'
      ).toString('base64url')
      expect(verifyActorToken(`${tamperedPayload}.${sigB64}`, now)).toBeNull()

      const firstChar = sigB64[0] === 'a' ? 'b' : 'a'
      expect(
        verifyActorToken(`${payloadB64}.${firstChar}${sigB64.slice(1)}`, now)
      ).toBeNull()
      expect(verifyActorToken(`${payloadB64}.short`, now)).toBeNull()

      const badJsonPayload = Buffer.from('not-json', 'utf8').toString(
        'base64url'
      )
      expect(
        verifyActorToken(
          `${badJsonPayload}.${signPayload(badJsonPayload)}`,
          now
        )
      ).toBeNull()

      const nonFiniteExpPayload = Buffer.from(
        JSON.stringify({ oid: 'user-oid-1', exp: 'never' }),
        'utf8'
      ).toString('base64url')
      expect(
        verifyActorToken(
          `${nonFiniteExpPayload}.${signPayload(nonFiniteExpPayload)}`,
          now
        )
      ).toBeNull()

      expect(
        verifyActorToken(token, now + config.get('session.cache.ttl') + 1)
      ).toBeNull()
    })
  })

  describe('pendingCaseAction session helpers', () => {
    const baseAction = {
      action: 'assign',
      type: 'direct-producers',
      page: 2,
      sort: 'name[desc]',
      caseIds: ['case-1', 'case-2'],
      expectedUserId: 'user-oid-1'
    }

    it('stores, consumes once, and clears a valid pending action', () => {
      const now = 1_700_000_000_000
      const request = makeFakeRequest()

      storePendingCaseAction(request, baseAction, now)
      expect(request.store[PENDING_CASE_ACTION_SESSION_KEY]).toEqual({
        ...baseAction,
        expiresAt: now + PENDING_ACTION_TTL_MS
      })

      const consumed = consumePendingCaseAction(
        request,
        { action: 'assign', sessionUserId: 'user-oid-1' },
        now + PENDING_ACTION_TTL_MS
      )
      expect(consumed).toEqual({
        ...baseAction,
        expiresAt: now + PENDING_ACTION_TTL_MS
      })
      expect(request.store[PENDING_CASE_ACTION_SESSION_KEY]).toBeUndefined()
      expect(
        consumePendingCaseAction(
          request,
          { action: 'assign', sessionUserId: 'user-oid-1' },
          now
        )
      ).toBeNull()
    })

    it('stores no sort when none is given', () => {
      const now = 1_700_000_000_000
      const request = makeFakeRequest()
      const { sort, ...withoutSort } = baseAction

      storePendingCaseAction(request, withoutSort, now)

      expect(request.store[PENDING_CASE_ACTION_SESSION_KEY].sort).toBeNull()
      expect(
        consumePendingCaseAction(
          request,
          { action: 'assign', sessionUserId: 'user-oid-1' },
          now
        )
      ).toMatchObject({ sort: null })
    })

    it('rejects a pending action with an invalid sort', () => {
      const now = 1_700_000_000_000
      const request = makeFakeRequest()

      storePendingCaseAction(request, { ...baseAction, sort: 'name' }, now)

      expect(
        consumePendingCaseAction(
          request,
          { action: 'assign', sessionUserId: 'user-oid-1' },
          now
        )
      ).toBeNull()
    })

    it('returns null without clearing when no pending action is stored', () => {
      const request = makeFakeRequest()

      expect(
        consumePendingCaseAction(request, {
          action: 'assign',
          sessionUserId: 'user-oid-1'
        })
      ).toBeNull()
      expect(request.yar.clear).not.toHaveBeenCalled()
    })

    it.each([
      ['wrong action', { action: 'unassign' }, { action: 'assign' }],
      [
        'expired action',
        {},
        { action: 'assign', expiresCheckDelta: PENDING_ACTION_TTL_MS + 1 }
      ],
      [
        'different session user ID',
        { expectedUserId: 'user-oid-1' },
        { action: 'assign', sessionUserId: 'user-oid-2' }
      ],
      ['invalid organisation type', { type: 'everyone' }, { action: 'assign' }],
      ['non-array caseIds', { caseIds: 'case-1' }, { action: 'assign' }],
      ['non-finite expiresAt', { expiresAt: Number.NaN }, { action: 'assign' }],
      ['invalid page (0)', { page: 0 }, { action: 'assign' }],
      ['invalid page (float)', { page: 1.5 }, { action: 'assign' }],
      ['invalid page (string)', { page: '2' }, { action: 'assign' }]
    ])(
      'clears session key and returns null on %s',
      (_, storedOverrides, consumeOverrides) => {
        const now = 1_700_000_000_000
        const request = makeFakeRequest()
        storePendingCaseAction(
          request,
          { ...baseAction, ...storedOverrides },
          now
        )
        if ('expiresAt' in storedOverrides) {
          request.store[PENDING_CASE_ACTION_SESSION_KEY].expiresAt =
            storedOverrides.expiresAt
        }

        const consumed = consumePendingCaseAction(
          request,
          {
            action: consumeOverrides.action,
            sessionUserId: consumeOverrides.sessionUserId ?? 'user-oid-1'
          },
          now + (consumeOverrides.expiresCheckDelta ?? 0)
        )

        expect(consumed).toBeNull()
        expect(request.store[PENDING_CASE_ACTION_SESSION_KEY]).toBeUndefined()
      }
    )

    it('clears the pending action explicitly via clearPendingCaseAction', () => {
      const request = makeFakeRequest()
      storePendingCaseAction(request, baseAction)

      clearPendingCaseAction(request)

      expect(request.yar.clear).toHaveBeenCalledWith(
        PENDING_CASE_ACTION_SESSION_KEY
      )
      expect(request.store[PENDING_CASE_ACTION_SESSION_KEY]).toBeUndefined()
    })
  })
})
