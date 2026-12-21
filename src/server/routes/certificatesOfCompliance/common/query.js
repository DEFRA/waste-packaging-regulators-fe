import {
  assertOptionalAllowedValue,
  assertOptionalLang,
  assertOptionalPattern
} from '#server/common/helpers/query-validation.js'
import {
  VALID_ORGANISATION_TYPES,
  VALID_SUBMISSION_STATUSES
} from './constants.js'

const OBLIGATION_YEAR_QUERY_PATTERN = /^\d{4}$/

export function validateBaseListContextQuery(query) {
  assertOptionalAllowedValue(query.type, VALID_ORGANISATION_TYPES, 'type')
  assertOptionalAllowedValue(query.tab, VALID_SUBMISSION_STATUSES, 'tab')
  assertOptionalLang(query.lang)
  return query
}

export function validateDetailQuery(query) {
  validateBaseListContextQuery(query)
  assertOptionalPattern(
    query.obligationYear,
    OBLIGATION_YEAR_QUERY_PATTERN,
    'obligationYear',
    { allowEmpty: true }
  )
  return query
}

export function getBaseQueryString(request) {
  const qs = new URLSearchParams()
  if (request.query.type) {
    qs.set('type', request.query.type)
  }
  if (request.query.tab) {
    qs.set('tab', request.query.tab)
  }
  return qs.toString() ? `?${qs.toString()}` : ''
}
