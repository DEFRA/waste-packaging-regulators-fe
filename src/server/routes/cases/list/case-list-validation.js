import Boom from '@hapi/boom'
import { config } from '#config/config.js'
import {
  assertOptionalAllowedValue,
  assertOptionalLang,
  assertOptionalPattern,
  assertOptionalString
} from '#server/common/helpers/query-validation.js'
import { VALID_ORGANISATION_TYPES } from '#server/routes/certificatesOfCompliance/common/constants.js'
import { CASE_LIST_TABS as TABS } from '../common/constants.js'
import { TAB_UNASSIGNED } from './case-list-banners.js'
import {
  CASE_SORT_QUERY_PATTERN,
  isUnsortableColumnForTab
} from './case-list-sort.js'

export const PAGE_QUERY_PATTERN = /^-?[A-Za-z0-9]+$/
export const INVALID_SORT_ERROR = 'Invalid sort'

export function validateCasesListQuery(query) {
  validateCasesActionQuery(query)
  assertOptionalAllowedValue(query.tab, TABS, 'tab')
  assertOptionalString(query.search, 'search')
  if (isUnsortableColumnForTab(query.sort, query.tab ?? TAB_UNASSIGNED)) {
    throw new Error(INVALID_SORT_ERROR)
  }
  return query
}

function validateCasesActionQuery(query) {
  if (!config.get('caseManagement.enabled')) {
    throw Boom.notFound()
  }
  assertOptionalAllowedValue(query.type, VALID_ORGANISATION_TYPES, 'type')
  assertOptionalPattern(query.page, PAGE_QUERY_PATTERN, 'page', {
    allowEmpty: true
  })
  assertOptionalPattern(query.sort, CASE_SORT_QUERY_PATTERN, 'sort', {
    allowEmpty: true
  })
  assertOptionalLang(query.lang)
  return query
}

export function validateCasesActionQueryForTabs(tabs) {
  return (query) => {
    validateCasesActionQuery(query)
    assertOptionalAllowedValue(query.tab, tabs, 'tab')
    return query
  }
}
