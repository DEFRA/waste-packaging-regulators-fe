import { describe, expect, test } from 'vitest'
import {
  assertOptionalAllowedValue,
  assertOptionalLang,
  assertOptionalPattern,
  assertOptionalString
} from './query-validation.js'

describe('query-validation', () => {
  describe('assertOptionalAllowedValue', () => {
    const allowed = ['pending', 'accepted']

    test('allows undefined', () => {
      expect(() =>
        assertOptionalAllowedValue(undefined, allowed, 'tab')
      ).not.toThrow()
    })

    test('allows a value in the allowlist', () => {
      expect(() =>
        assertOptionalAllowedValue('pending', allowed, 'tab')
      ).not.toThrow()
    })

    test('throws for a disallowed string', () => {
      expect(() =>
        assertOptionalAllowedValue('banana', allowed, 'tab')
      ).toThrow('Invalid tab')
    })

    test('throws for a non-string array', () => {
      expect(() =>
        assertOptionalAllowedValue(['pending', 'accepted'], allowed, 'tab')
      ).toThrow('Invalid tab')
    })
  })

  describe('assertOptionalPattern', () => {
    const pattern = /^\d+$/

    test('allows undefined', () => {
      expect(() =>
        assertOptionalPattern(undefined, pattern, 'page')
      ).not.toThrow()
    })

    test('allows matching string', () => {
      expect(() => assertOptionalPattern('12', pattern, 'page')).not.toThrow()
    })

    test('rejects empty string by default', () => {
      expect(() => assertOptionalPattern('', pattern, 'page')).toThrow(
        'Invalid page'
      )
    })

    test('allows empty string when allowEmpty is true', () => {
      expect(() =>
        assertOptionalPattern('', pattern, 'page', { allowEmpty: true })
      ).not.toThrow()
    })

    test('throws for a non-matching string', () => {
      expect(() => assertOptionalPattern('1 OR 1=1', pattern, 'page')).toThrow(
        'Invalid page'
      )
    })

    test('throws for a non-string array', () => {
      expect(() => assertOptionalPattern(['1', '2'], pattern, 'page')).toThrow(
        'Invalid page'
      )
    })
  })

  describe('assertOptionalString', () => {
    test('allows undefined', () => {
      expect(() => assertOptionalString(undefined, 'search')).not.toThrow()
    })

    test('allows a string including empty string', () => {
      expect(() => assertOptionalString('', 'search')).not.toThrow()
      expect(() => assertOptionalString('Acme Ltd', 'search')).not.toThrow()
    })

    test('throws for a non-string array', () => {
      expect(() => assertOptionalString(['foo', 'bar'], 'search')).toThrow(
        'Invalid search'
      )
    })
  })

  describe('assertOptionalLang', () => {
    test.each([undefined, 'en', 'cy', 'en-GB', 'CY', 'fr', 'en-Latn-GB'])(
      'allows %s',
      (value) => {
        expect(() => assertOptionalLang(value)).not.toThrow()
      }
    )

    test.each(['123', "en-GB' OR 1=1", '', ['en', 'cy']])(
      'throws for invalid lang %s',
      (value) => {
        expect(() => assertOptionalLang(value)).toThrow('Invalid lang')
      }
    )
  })
})
