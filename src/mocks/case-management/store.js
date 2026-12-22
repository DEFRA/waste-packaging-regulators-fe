import {
  createApplyCaseAction,
  createAssignCases,
  createUnassignCases
} from './store-case-actions.js'

export {
  MAX_ACTOR_NAME_LENGTH,
  MAX_ASSIGNEE_ID_LENGTH,
  MAX_BULK_ASSIGN_COUNT,
  MAX_BULK_UNASSIGN_COUNT,
  MAX_CASE_ID_LENGTH
} from './store-validation.js'

const DEFAULT_LIST_PAGE_SIZE = 20
const MAX_LIST_PAGE_SIZE = 100

export const MAX_LIST_PAGE = 1000
export const ASSIGNED_TO_VALUES = ['self', 'others', 'nobody']

function cloneCaseRecord(record) {
  return {
    ...record,
    displayData: record.displayData
      ? Object.fromEntries(
          Object.entries(record.displayData).map(([k, v]) => [
            k,
            v && typeof v === 'object' ? { ...v } : v
          ])
        )
      : undefined,
    decision: record.decision ? { ...record.decision } : undefined,
    timeline: Array.isArray(record.timeline)
      ? record.timeline.map((entry) => ({
          ...entry,
          details: entry.details ? { ...entry.details } : undefined
        }))
      : undefined
  }
}

function toListItem(record) {
  const clone = cloneCaseRecord(record)
  delete clone.timeline
  delete clone.decision
  return clone
}

function caseTypesInclude(caseTypes, itemCaseType) {
  if (!caseTypes?.length) {
    return true
  }
  return caseTypes.some(
    (type) => String(type).toLowerCase() === String(itemCaseType).toLowerCase()
  )
}

function stateIdsInclude(stateIds, itemStateId) {
  if (!stateIds?.length) {
    return true
  }
  return stateIds.some(
    (stateId) =>
      String(stateId).trim().toLowerCase() === String(itemStateId).toLowerCase()
  )
}

function matchesAssignedTo(item, assignedTo, callerUserId) {
  switch (assignedTo) {
    case 'self':
      return Boolean(item.assignedToId) && item.assignedToId === callerUserId
    case 'others':
      return Boolean(item.assignedToId) && item.assignedToId !== callerUserId
    case 'nobody':
      return !item.assignedToId
    default:
      throw new Error(`Unknown assignedTo value '${assignedTo}'`)
  }
}

function matchesAssignedToFilter(item, assignedTo, callerUserId) {
  if (!assignedTo?.length) {
    return true
  }
  return assignedTo.some((value) =>
    matchesAssignedTo(item, value, callerUserId)
  )
}

function displayFieldValue(displayData, fieldName) {
  const field = displayData?.[fieldName]
  if (field == null) {
    return null
  }
  if (typeof field === 'object' && field !== null && 'value' in field) {
    return field.value ?? null
  }
  return String(field)
}

function organisationSearchHaystack(item) {
  const displayData = item.displayData ?? {}
  const parts = [
    displayFieldValue(displayData, 'organisationName'),
    displayFieldValue(displayData, 'organisationReference'),
    item.orgId
  ].filter(Boolean)
  return parts.join(' ').toLowerCase()
}

function caseMatchesOrganisationSearch(item, search) {
  if (!search) {
    return true
  }
  return organisationSearchHaystack(item).includes(search.toLowerCase())
}

function caseMatchesNationCaseTypeAndProducer(item, filters) {
  if (filters.nation && item.nation !== filters.nation) {
    return false
  }
  if (!caseTypesInclude(filters.caseTypes, item.caseType)) {
    return false
  }
  if (
    filters.producerTypes?.length &&
    !filters.producerTypes.includes(item.producerType)
  ) {
    return false
  }
  return true
}

function caseMatchesSearchFilters(item, filters) {
  if (!caseMatchesNationCaseTypeAndProducer(item, filters)) {
    return false
  }
  if (filters.relevantYear != null) {
    const year = Number.parseInt(
      displayFieldValue(item.displayData ?? {}, 'obligationYear') ?? '',
      10
    )
    if (year !== filters.relevantYear) {
      return false
    }
  }
  return caseMatchesOrganisationSearch(item, filters.search)
}

function caseMatchesListFilters(item, filters) {
  if (!caseMatchesNationCaseTypeAndProducer(item, filters)) {
    return false
  }
  if (!stateIdsInclude(filters.stateIds, item.stateId)) {
    return false
  }
  if (
    !matchesAssignedToFilter(item, filters.assignedTo, filters.callerUserId)
  ) {
    return false
  }
  if (filters.isTerminal != null && item.isTerminal !== filters.isTerminal) {
    return false
  }
  if (filters.orgId && item.orgId !== filters.orgId) {
    return false
  }
  if (
    filters.search &&
    !String(item.id).toLowerCase().startsWith(filters.search.toLowerCase())
  ) {
    return false
  }
  return true
}

function compareSubmittedDesc(a, b) {
  const aTime = a.submittedAt ? Date.parse(a.submittedAt) : 0
  const bTime = b.submittedAt ? Date.parse(b.submittedAt) : 0
  return bTime - aTime
}

function dateSubmittedSortTime(item) {
  const fromDisplay = displayFieldValue(item.displayData, 'dateSubmitted')
  const displayTime = fromDisplay ? Date.parse(fromDisplay) : Number.NaN
  if (Number.isFinite(displayTime)) {
    return displayTime
  }
  return item.submittedAt ? Date.parse(item.submittedAt) : 0
}

function compareDateSubmittedDesc(a, b) {
  const diff = dateSubmittedSortTime(b) - dateSubmittedSortTime(a)
  if (diff !== 0) {
    return diff
  }
  return compareSubmittedDesc(a, b)
}

function compareForSearchFilters(filters) {
  const sort = filters.sort?.trim().toLowerCase()
  const dir = filters.dir?.trim().toLowerCase()
  if (sort === 'datesubmitted') {
    return dir === 'asc'
      ? (a, b) => -compareDateSubmittedDesc(a, b)
      : compareDateSubmittedDesc
  }
  return compareDateSubmittedDesc
}

function paginateItems(items, page, pageSize) {
  const safePage = Number.isFinite(page) ? Math.max(1, page) : 1
  const safePageSize = Number.isFinite(pageSize)
    ? Math.min(MAX_LIST_PAGE_SIZE, Math.max(1, pageSize))
    : DEFAULT_LIST_PAGE_SIZE
  const start = (safePage - 1) * safePageSize

  return {
    items: items.slice(start, start + safePageSize).map(toListItem),
    totalCount: items.length,
    page: safePage,
    pageSize: safePageSize
  }
}

export function createCaseManagementStore(records = []) {
  const cases = records.map(cloneCaseRecord)

  function listCases(filters = {}) {
    const filtered = cases
      .filter((item) => caseMatchesListFilters(item, filters))
      .sort(compareSubmittedDesc)
    return paginateItems(filtered, filters.page, filters.pageSize)
  }

  function searchCases(filters = {}) {
    const filtered = cases
      .filter((item) => caseMatchesSearchFilters(item, filters))
      .sort(compareForSearchFilters(filters))
    return paginateItems(filtered, filters.page, filters.pageSize)
  }

  function getCaseById(id, nation) {
    const found = cases.find((item) => item.id === id)
    if (!found) {
      return null
    }
    if (nation && found.nation !== nation) {
      return null
    }
    return cloneCaseRecord(found)
  }

  return {
    listCases,
    searchCases,
    getCaseById,
    assignCases: createAssignCases(cases, toListItem),
    unassignCases: createUnassignCases(cases, toListItem),
    applyAction: createApplyCaseAction(cases, cloneCaseRecord)
  }
}
